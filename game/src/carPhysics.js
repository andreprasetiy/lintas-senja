// Arcade car handling, run at a fixed step. The car keeps a world velocity; each step splits it into
// forward and sideways parts, lets the tyres eat the sideways part (fast with grip, slowly in a
// drift), and adds throttle, brake and drag to the forward part. Turning is limited by the grip the
// class has, so a car arriving too fast at a hairpin runs wide: brake before the corner.

import { DRIFT, NITRO, OFFROAD, WALL_VERGE } from './config.js';
import { locate } from './trackPath.js';

export function createCar(spec, livery, path, s, lateral) {
  const i = Math.round(s / path.step);
  const idx = ((i % path.count) + path.count) % path.count;
  const car = {
    spec,
    livery,
    x: path.xs[idx] + path.nx[idx] * lateral,
    z: path.zs[idx] + path.nz[idx] * lateral,
    heading: path.heading[idx],
    vx: 0,
    vz: 0,
    speed: 0,
    slip: 0,
    yawRate: 0,
    steer: 0,
    input: { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false },
    drifting: false,
    driftCharge: 0,
    boostTime: 0,
    nitro: 0.35,
    usingNitro: false,
    offroad: false,
    scrape: 0,
    trackIndex: idx,
    s: idx * path.step,
    lateral,
    distance: idx * path.step - path.length,
    events: [],
  };
  car.distance = car.s > path.length / 2 ? car.s - path.length : car.s;
  return car;
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Advances one car by dt under its current input. Collisions with walls happen here. */
export function stepCar(car, path, dt) {
  const spec = car.spec;
  const inp = car.input;
  const fx = Math.cos(car.heading);
  const fz = Math.sin(car.heading);
  const rx = -fz;
  const rz = fx;
  let fwd = car.vx * fx + car.vz * fz;
  let side = car.vx * rx + car.vz * rz;

  // Steering eases toward the input and narrows at speed.
  const steerRate = 5.5;
  car.steer += clamp(inp.steer - car.steer, -steerRate * dt, steerRate * dt);
  const absF = Math.abs(fwd);
  const steerAngle = car.steer * 0.62 / (1 + absF / 26);

  // Drift: handbrake while turning at speed loosens the rear and charges a boost.
  const wantsDrift = inp.drift && absF > DRIFT.minSpeed && Math.abs(car.steer) > 0.25;
  if (wantsDrift && !car.drifting) car.events.push('drift-start');
  if (!wantsDrift && car.drifting) {
    if (car.driftCharge > 0.5) {
      car.boostTime = DRIFT.boostTime * Math.min(1, car.driftCharge);
      car.events.push('boost');
    }
    car.driftCharge = 0;
  }
  car.drifting = wantsDrift;
  if (car.drifting) car.driftCharge = Math.min(1.5, car.driftCharge + DRIFT.chargeRate * dt * (Math.abs(side) / 6 + 0.5));

  // Yaw: bicycle model, capped by what the tyres can hold. A drift lets the nose swing further.
  let yaw = (fwd * Math.tan(steerAngle)) / spec.wheelbase;
  const gripScale = car.offroad ? OFFROAD.gripScale : 1;
  const latLimit = spec.maxLat * gripScale * (car.drifting ? 1.45 : 1);
  if (absF > 1) yaw = clamp(yaw, -latLimit / absF, latLimit / absF);
  if (car.drifting) yaw *= 1.25;
  car.yawRate += (yaw - car.yawRate) * Math.min(1, dt * 10);
  car.heading += car.yawRate * dt;

  // Split the old velocity along the new nose: the turn just made becomes sideways slide.
  {
    const hx = Math.cos(car.heading);
    const hz = Math.sin(car.heading);
    fwd = car.vx * hx + car.vz * hz;
    side = car.vx * -hz + car.vz * hx;
  }

  // Engine, brakes and drag on the forward part.
  car.usingNitro = inp.nitro && car.nitro > 0.02 && fwd > 5;
  if (car.usingNitro) car.nitro = Math.max(0, car.nitro - NITRO.drain * dt);
  else car.nitro = Math.min(NITRO.max, car.nitro + NITRO.passiveFill * dt);
  if (car.boostTime > 0) car.boostTime -= dt;
  const boosting = car.boostTime > 0 || car.usingNitro;
  const top = (spec.topSpeed + (car.boostTime > 0 ? DRIFT.boostTop : 0) + (car.usingNitro ? NITRO.top : 0)) * (car.offroad ? OFFROAD.topScale : 1);
  if (inp.throttle > 0) {
    const ratio = Math.max(0, fwd / top);
    const room = Math.max(0, 1 - ratio * ratio);
    fwd += inp.throttle * (spec.accel * room + (boosting ? DRIFT.boostAccel : 0)) * dt;
  }
  if (inp.brake > 0) {
    if (fwd > 0.5) fwd = Math.max(0, fwd - inp.brake * spec.brake * dt);
    else fwd = Math.max(-12, fwd - inp.brake * 8 * dt);
  }
  const drag = 0.0011 * fwd * Math.abs(fwd) + (car.offroad ? OFFROAD.drag * Math.sign(fwd) * Math.min(Math.abs(fwd), 20) * 0.4 : 0);
  fwd -= drag * dt;
  if (fwd > top) fwd += (top - fwd) * Math.min(1, dt * 1.5);
  if (inp.throttle === 0 && inp.brake === 0) fwd *= 1 - 0.18 * dt;
  if (car.drifting) fwd *= 1 - 0.1 * dt;

  // Tyres eat the sideways slide; less grip while drifting.
  const grip = (car.drifting ? spec.driftGrip : spec.grip) * gripScale;
  side *= Math.exp(-grip * dt);

  const nfx = Math.cos(car.heading);
  const nfz = Math.sin(car.heading);
  car.vx = nfx * fwd + -nfz * side;
  car.vz = nfz * fwd + nfx * side;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.speed = fwd;
  car.slip = Math.abs(side);

  // Where the car is on the track, and the walls beyond the verge.
  const where = locate(path, car.x, car.z, car.trackIndex);
  let ds = where.s - car.s;
  if (ds < -path.length / 2) ds += path.length;
  if (ds > path.length / 2) ds -= path.length;
  car.distance += ds;
  car.s = where.s;
  car.trackIndex = where.index;
  car.lateral = where.lateral;
  const hw = path.halfWidth;
  car.offroad = Math.abs(where.lateral) > hw + 0.6;
  const wall = hw + WALL_VERGE;
  car.scrape = Math.max(0, car.scrape - dt);
  if (Math.abs(where.lateral) > wall) {
    const i = where.index;
    const sign = Math.sign(where.lateral);
    const push = Math.abs(where.lateral) - wall;
    car.x -= path.nx[i] * sign * push;
    car.z -= path.nz[i] * sign * push;
    // Remove the velocity into the wall and scrub some speed.
    const into = car.vx * path.nx[i] * sign + car.vz * path.nz[i] * sign;
    if (into > 0) {
      car.vx -= path.nx[i] * sign * into * 1.3;
      car.vz -= path.nz[i] * sign * into * 1.3;
      const scrub = 1 - Math.min(0.35, into * 0.03 + 0.02);
      car.vx *= scrub;
      car.vz *= scrub;
      car.scrape = 0.25;
      car.events.push(into > 6 ? 'crash' : 'scrape');
      // Turn the nose back along the wall.
      const along = path.heading[i];
      let d = along - car.heading;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      if (Math.abs(d) < Math.PI / 2) car.heading += d * 0.25;
    }
  }
}

/** Pushes overlapping cars apart and trades some of their speed, heavier cars shoving harder. */
export function collideCars(cars) {
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const A = cars[a];
      const B = cars[b];
      const dx = B.x - A.x;
      const dz = B.z - A.z;
      const minD = (A.spec.length + B.spec.length) * 0.42;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minD * minD || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      const overlap = minD - d;
      const wa = B.spec.mass / (A.spec.mass + B.spec.mass);
      const wb = 1 - wa;
      A.x -= nx * overlap * wa;
      A.z -= nz * overlap * wa;
      B.x += nx * overlap * wb;
      B.z += nz * overlap * wb;
      const rel = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rel < 0) {
        const j = -rel * 0.8;
        A.vx -= nx * j * wa;
        A.vz -= nz * j * wa;
        B.vx += nx * j * wb;
        B.vz += nz * j * wb;
        A.events.push('bump');
        B.events.push('bump');
      }
    }
  }
}
