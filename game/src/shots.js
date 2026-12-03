// Screenshot scenes, opened with ?shot=<name>. Each one runs the real game code headless to a set
// moment (same seed, same frame every time), renders one frame and sets window.__shotReady so the
// capture tool knows to take the picture. Nothing here is drawn by hand: these are game frames.

import { SIM_STEP } from './config.js';
import { updateChaseCamera, setStaticCamera } from './chaseCamera.js';
import { pointAt } from './trackPath.js';

function rivalsAhead(race) {
  const p = race.player;
  const fx = Math.cos(p.heading);
  const fz = Math.sin(p.heading);
  let ahead = 0;
  let near = 0;
  for (const c of race.cars) {
    if (c === p) continue;
    const dx = c.x - p.x;
    const dz = c.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 32) near++;
    if (d < 40 && d > 6 && (dx * fx + dz * fz) / d > 0.8) ahead++;
  }
  return { ahead, near };
}

/** Cover: mid-race, sliding into a corner with the pack in front. */
function raceShot(app) {
  const setup = (seed) => {
    app.useTrack(0);
    const race = app.setupRace('kancil', { seed, autopilot: true });
    race.player.driver.drifter = true;
    race.player.driver.skill = 0.97;
    return race;
  };
  // Pass 1: over a few seeds, find the moment on lap 2 with the most rivals in view in a slide.
  let best = { score: -1, step: 0, seed: 11 };
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const race = setup(seed);
    let step = 0;
    while (race.time < 110) {
      app.simStep(SIM_STEP, { sound: false });
      step++;
      const p = race.player;
      if (p.lap > 1 || race.time < 7) continue;
      const { ahead, near } = rivalsAhead(race);
      const score = Math.min(ahead, 4) * 3 + near + (p.drifting ? 4 : 0) + (p.slip > 3 ? 2 : 0) + (p.speed > 25 ? 1 : 0);
      if (score > best.score) best = { score, step, seed };
    }
  }
  // Pass 2: replay to that moment with the camera following.
  const race = setup(best.seed);
  for (let k = 0; k < best.step; k++) {
    app.simStep(SIM_STEP, { sound: false });
    if (best.step - k < 240) updateChaseCamera(app.cam, race.player, SIM_STEP, 'chase');
  }
  app.poseAll(1 / 60);
  app.stage.follow(race.player.x, race.player.z);
  app.hud.show(true);
  app.hud.callout('', '', 0, 0);
  app.hud.update(race, 1);
}

/** The grid at the start: three red lights on, the field waiting under the gantry. */
function startShot(app) {
  app.useTrack(1);
  const race = app.setupRace('banteng', { seed: 2 });
  while (race.time < -1.6) app.simStep(SIM_STEP, { sound: false });
  app.poseAll(1);
  const path = race.path;
  const from = pointAt(path, path.length - 50, 3.5);
  const to = pointAt(path, 6, 0);
  setStaticCamera(app.cam, [from.x, 6.5, from.z], [to.x, 4.2, to.z], 60);
  app.stage.follow(to.x, to.z);
  app.hud.show(true);
  app.hud.update(race, 0);
  app.hud.callout('GET READY', 'Lights out and away we go', 10, 0);
}

/** Taking the chequered flag under the gantry at night. */
function finishShot(app) {
  app.useTrack(2);
  const race = app.setupRace('elang', { seed: 5, autopilot: true });
  race.player.driver.skill = 1.02;
  const target = race.laps * race.path.length;
  while (race.player.distance < target - 4 && race.time < 400) app.simStep(SIM_STEP, { sound: false });
  // Let it cross the line so the finish registers.
  while (!race.player.finished && race.time < 400) app.simStep(SIM_STEP, { sound: false });
  for (let k = 0; k < 18; k++) app.simStep(SIM_STEP, { sound: false });
  app.poseAll(1);
  const path = race.path;
  const p = race.player;
  const from = pointAt(path, 22, -3.5);
  setStaticCamera(app.cam, [from.x, 2.2, from.z], [p.x, 3.4, p.z], 62);
  app.stage.follow(p.x, p.z);
  app.hud.show(true);
  app.hud.update(race, 0);
  const place = p.place;
  app.hud.callout('FINISH', place === 1 ? `Winner! • best lap ${bestOf(p)}` : `${place}${place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'} place • best lap ${bestOf(p)}`, 10, 0, { high: true });
}

function bestOf(car) {
  const t = Math.min(...car.lapTimes);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

/** The garage: three cars on the grid, the circuit cards below. */
function garageShot(app) {
  app.menus.state.car = 2;
  app.menus.state.track = 0;
  app.toGarage();
  app.garageCamera(1.5);
}

const SHOTS = { race: raceShot, start: startShot, finish: finishShot, garage: garageShot };

export function runShot(name, app) {
  const fn = SHOTS[name] || raceShot;
  fn(app);
  app.render();
  // Two animation frames so the DOM HUD and the WebGL frame are both on screen before capture.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    app.render();
    window.__shotReady = true;
  }));
}
