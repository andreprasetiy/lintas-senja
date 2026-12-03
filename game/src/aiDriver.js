// Rival drivers. Each one follows its own line across the road, looks ahead for the slowest corner
// it can still brake for, and lifts or brakes to arrive at that corner's speed. A light rubber band
// keeps the field together: a rival far ahead of the player lifts a touch, one far behind pushes.

import { wrapIndex } from './trackPath.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function createDriver(rng, skill) {
  return {
    skill,
    lineBias: rng.range(-0.35, 0.35),
    wobble: rng.range(0, Math.PI * 2),
    aggression: rng.range(0.9, 1.05),
    drifter: rng.next() < 0.5,
    rubber: 1,
  };
}

/** The speed the car can carry at sample i given its grip, from the track curvature. */
function cornerSpeed(path, i, maxLat) {
  const k = Math.abs(path.curv[i]);
  return k < 1e-4 ? 999 : Math.sqrt(maxLat / k);
}

/** Lateral target on the road at sample i: outside on entry, inside at the apex, as a racer would. */
function racingLine(path, i, bias) {
  const hw = path.halfWidth;
  const ahead = path.curv[wrapIndex(path, i + 18)];
  const here = path.curv[i];
  const k = Math.abs(here) > Math.abs(ahead) ? here : ahead;
  const toward = clamp(k * 300, -1, 1);
  return clamp(toward * hw * 0.6 + bias * hw, -hw + 1.6, hw - 1.6);
}

/** Sets car.input for this step. `leaderGap` is the car's distance ahead of the player in metres. */
export function driveCar(driver, car, path, leaderGap, time) {
  const v = Math.max(0, car.speed);
  const spec = car.spec;
  const maxLat = spec.maxLat * 0.93 * driver.skill;
  const brakeDecel = spec.brake * 0.8;

  // Rubber band, gentle and bounded.
  const band = clamp(-leaderGap / 250, -0.06, 0.07);
  driver.rubber += (1 + band - driver.rubber) * 0.01;
  const topCap = spec.topSpeed * driver.skill * driver.rubber;

  // Look ahead up to 160 m for the speed limit that matters now.
  let target = topCap;
  const steps = Math.ceil(160 / path.step);
  for (let k = 2; k < steps; k += 2) {
    const i = wrapIndex(path, car.trackIndex + k);
    const lim = cornerSpeed(path, i, maxLat) * driver.aggression;
    const dist = k * path.step;
    const allowed = Math.sqrt(lim * lim + 2 * brakeDecel * dist);
    if (allowed < target) target = allowed;
  }

  // Aim at a point on the racing line ahead.
  const lookIdx = wrapIndex(path, car.trackIndex + Math.round((7 + v * 0.42) / path.step));
  const lineLat = racingLine(path, lookIdx, driver.lineBias) + Math.sin(time * 0.37 + driver.wobble) * 0.8;
  const tx = path.xs[lookIdx] + path.nx[lookIdx] * lineLat;
  const tz = path.zs[lookIdx] + path.nz[lookIdx] * lineLat;
  let want = Math.atan2(tz - car.z, tx - car.x) - car.heading;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  const steer = clamp(want * 2.6, -1, 1);

  const inp = car.input;
  inp.steer = steer;
  if (v > target + 1.5) {
    inp.throttle = 0;
    inp.brake = clamp((v - target) / 8, 0.25, 1);
  } else if (v > target - 1) {
    inp.throttle = 0.35;
    inp.brake = 0;
  } else {
    inp.throttle = 1;
    inp.brake = 0;
  }
  // Some rivals flick into a drift in the slower corners: it looks good and costs them a little.
  const kNow = Math.abs(path.curv[wrapIndex(path, car.trackIndex + 6)]);
  inp.drift = driver.drifter && kNow > 1 / 45 && v > 20;
  inp.nitro = false;
}
