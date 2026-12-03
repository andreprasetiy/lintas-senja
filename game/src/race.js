// One race: the grid, the countdown, laps and lap times, positions and the finish order.
// Pure simulation, no rendering, so a whole race can be stepped headless for tests and screenshots.

import { CAR_CLASSES, LAPS, PLAYER_LIVERY, RIVALS, SIM_STEP } from './config.js';
import { createCar, stepCar, collideCars } from './carPhysics.js';
import { createDriver, driveCar } from './aiDriver.js';
import { createRandom } from './random.js';

export const COUNTDOWN_TIME = 4;

/**
 * Lines up the field: the player starts at the back of the grid so there is a race to win.
 * Options: { path, playerClass, seed, laps, autopilot }.
 */
export function createRace({ path, playerClass, seed = 1, laps = LAPS, autopilot = false }) {
  const rng = createRandom(seed);
  const cars = [];
  const roster = [...RIVALS];
  const total = roster.length + 1;
  for (let slot = 0; slot < total; slot++) {
    const row = Math.floor(slot / 2);
    const s = path.length - 12 - row * 9;
    const lateral = (slot % 2 === 0 ? -1 : 1) * path.halfWidth * 0.32;
    const isPlayer = slot === total - 1;
    const r = isPlayer ? null : roster[slot];
    const spec = CAR_CLASSES[isPlayer ? playerClass : r.car];
    const livery = isPlayer ? { ...PLAYER_LIVERY } : { body: r.body, stripe: r.stripe, name: r.name };
    const car = createCar(spec, livery, path, s, lateral);
    car.id = slot;
    car.isPlayer = isPlayer;
    car.driver = isPlayer && !autopilot ? null : createDriver(rng, isPlayer ? 0.99 : r.skill);
    car.lap = 0;
    car.lapStart = 0;
    car.lapTimes = [];
    car.finished = false;
    car.finishTime = 0;
    car.place = slot + 1;
    cars.push(car);
  }
  return {
    path,
    laps,
    cars,
    player: cars[cars.length - 1],
    time: -COUNTDOWN_TIME,
    phase: 'countdown',
    finishOrder: [],
    rng,
    events: [],
  };
}

/** Light index (0..5) of the start gantry during the countdown: 5 reds in, then out on green. */
export function countdownLights(race) {
  if (race.phase !== 'countdown') return { reds: 0, green: race.time < 1.2 };
  const t = race.time + COUNTDOWN_TIME;
  return { reds: Math.min(5, Math.floor(t / 0.75) + 1), green: false };
}

/** Advances the race one fixed step. Player input is already on race.player.input. */
export function stepRace(race, dt = SIM_STEP) {
  race.time += dt;
  const { path } = race;
  if (race.phase === 'countdown') {
    // Engines rev on the grid but nobody moves.
    for (const car of race.cars) {
      if (car.driver) car.input.throttle = 0;
    }
    if (race.time >= 0) {
      race.phase = 'racing';
      race.events.push('go');
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  const player = race.player;
  for (const car of race.cars) {
    if (car.driver) {
      driveCar(car.driver, car, path, car.distance - player.distance, race.time);
      if (car.finished) {
        car.input.throttle = 0.25;
        car.input.drift = false;
      }
    }
    stepCar(car, path, dt);
  }
  collideCars(race.cars);
  for (const car of race.cars) updateLaps(race, car);
  updatePlaces(race);
  if (player.finished && race.phase === 'racing') {
    race.phase = 'finished';
    race.events.push('finish');
  }
}

function updateLaps(race, car) {
  const { path } = race;
  const lapNow = Math.floor(car.distance / path.length);
  if (lapNow > car.lap) {
    car.lap = lapNow;
    if (lapNow >= 1 && !car.finished) {
      car.lapTimes.push(race.time - car.lapStart);
      car.lapStart = race.time;
      if (car.isPlayer) race.events.push(lapNow === race.laps ? 'final-line' : lapNow === race.laps - 1 ? 'final-lap' : 'lap');
    }
    if (lapNow >= race.laps && !car.finished) {
      car.finished = true;
      car.finishTime = race.time;
      race.finishOrder.push(car);
    }
  }
}

function updatePlaces(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.distance - a.distance;
  });
  order.forEach((car, i) => {
    car.place = i + 1;
  });
  race.order = order;
}

/** The lap the HUD shows: 1-based, never past the race's last lap. */
export function displayLap(race, car) {
  return Math.min(race.laps, Math.max(1, car.lap + 1));
}

/** Best lap of a car, or null before it has finished one. */
export function bestLap(car) {
  return car.lapTimes.length ? Math.min(...car.lapTimes) : null;
}

/** Formats seconds as m:ss.cc. */
export function formatTime(t) {
  if (t == null || !isFinite(t)) return '-:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

/** Collects and clears the one-off events of the cars and the race (for sound, effects, HUD). */
export function drainEvents(race) {
  const out = race.events.map((type) => ({ type, car: null }));
  race.events.length = 0;
  for (const car of race.cars) {
    for (const type of car.events) out.push({ type, car });
    car.events.length = 0;
  }
  return out;
}
