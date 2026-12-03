// The game's state machine and frame loop: title (an attract race runs behind the logo), garage,
// countdown and race, pause and results. It owns the stage for the current circuit, the car models,
// effects, camera, HUD, sound and input, and steps the race at a fixed rate.

import * as THREE from 'three';
import { CLASS_ORDER, MAX_STEPS_PER_FRAME, SIM_STEP } from './config.js';
import { TRACKS } from './tracks.js';
import { buildTrackPath } from './trackPath.js';
import { buildStage } from './stage.js';
import { setStartLights } from './trackMesh.js';
import { buildCarModel, poseCarModel } from './carModel.js';
import { createEffects, updateEffects } from './effects.js';
import { createChaseCamera, updateChaseCamera, addTrauma, setStaticCamera } from './chaseCamera.js';
import { createRace, stepRace, drainEvents, countdownLights } from './race.js';
import { createHud } from './hud.js';
import { createMenus } from './menus.js';
import { createRandom } from './random.js';

export function createGame({ canvas, hudRoot, menuRoot, renderer, input, audio }) {
  const paths = TRACKS.map(buildTrackPath);
  const stages = new Map();
  const cam = createChaseCamera(canvas.clientWidth / Math.max(1, canvas.clientHeight));
  const hud = createHud(hudRoot);
  const fxRng = createRandom(99);
  const rand = () => fxRng.next();

  const app = {
    mode: 'title',
    trackIndex: 0,
    stage: null,
    race: null,
    models: [],
    effects: null,
    cameraMode: 'chase',
    lastReds: 0,
    garageModels: [],
    time: 0,
    paths,
    cam,
    hud,
  };

  function stageFor(index) {
    if (!stages.has(index)) stages.set(index, buildStage(paths[index]));
    return stages.get(index);
  }

  function clearRaceObjects() {
    if (!app.stage) return;
    for (const m of app.models) app.stage.scene.remove(m.root);
    for (const m of app.garageModels) app.stage.scene.remove(m);
    if (app.effects) app.stage.scene.remove(app.effects.group);
    app.models = [];
    app.garageModels = [];
    app.effects = null;
  }

  /** Switches the 3D stage to a circuit. */
  function useTrack(index) {
    clearRaceObjects();
    app.trackIndex = index;
    app.stage = stageFor(index);
    hud.setTrack(paths[index]);
  }

  /** Builds a race on the current circuit with models and effects; `autopilot` drives the player. */
  function setupRace(playerClass, { seed = 1, autopilot = false, laps } = {}) {
    clearRaceObjects();
    const race = createRace({ path: paths[app.trackIndex], playerClass, seed, autopilot, laps });
    app.race = race;
    app.models = race.cars.map((car) => {
      const model = buildCarModel(car.spec.id, car.livery);
      if (app.stage.theme.night) {
        // At night each car carries its own pool of light so its paint still reads.
        const glow = new THREE.PointLight(0xfff0d8, 60, 16, 2);
        glow.position.set(0, 5, 0);
        model.root.add(glow);
      }
      app.stage.scene.add(model.root);
      poseCarModel(model, car, 1);
      return model;
    });
    app.effects = createEffects(app.stage.scene, app.stage.theme.night);
    app.lastReds = 0;
    cam.snapped = false;
    return race;
  }

  /** One fixed simulation step plus the effects that hang off it. */
  function simStep(dt = SIM_STEP, { sound = true } = {}) {
    const race = app.race;
    stepRace(race, dt);
    const lights = countdownLights(race);
    setStartLights(app.stage.lights, lights.reds, lights.green);
    if (sound && race.phase === 'countdown' && lights.reds !== app.lastReds && lights.reds > 0) audio.event('light');
    app.lastReds = lights.reds;
    for (const ev of drainEvents(race)) handleEvent(ev, sound);
    updateEffects(app.effects, race.cars, dt, rand);
  }

  function handleEvent(ev, sound) {
    const mine = !ev.car || ev.car.isPlayer;
    if (ev.type === 'go') hud.callout('GO!', '', 1.0);
    if (!mine) return;
    if (sound) audio.event(ev.type);
    if (ev.type === 'crash') addTrauma(cam, 0.7);
    if (ev.type === 'scrape') addTrauma(cam, 0.2);
    if (ev.type === 'bump') addTrauma(cam, 0.3);
    if (ev.type === 'boost') hud.callout('DRIFT BOOST!', '', 1.0);
    if (ev.type === 'final-lap') hud.callout('FINAL LAP', '', 1.8);
    if (ev.type === 'lap') hud.callout(`LAP ${app.race.player.lap + 1}`, '', 1.2);
    if (ev.type === 'finish') {
      const p = app.race.player.place;
      hud.callout('FINISH', p === 1 ? 'You win!' : `${p}${p === 2 ? 'nd' : p === 3 ? 'rd' : 'th'} place`, 3.5);
    }
  }

  function poseAll(dt) {
    app.race.cars.forEach((car, k) => poseCarModel(app.models[k], car, dt));
  }

  // ---- garage preview: the three cars parked on the grid of the chosen circuit ----
  function showGarage(state) {
    if (app.trackIndex !== state.track || !app.stage) useTrack(state.track);
    clearRaceObjects();
    const path = paths[app.trackIndex];
    const liveries = [{ body: 0xf2c230, stripe: 0x1a1a1a }, { body: 0xd8332b, stripe: 0xf4f0e6 }, { body: 0x2f7de1, stripe: 0xffffff }];
    const i = path.count - Math.round(22 / path.step);
    CLASS_ORDER.forEach((id, k) => {
      const model = buildCarModel(id, liveries[k]);
      // Seen from in front, so the row runs right to left to match the cards.
      const lat = (1 - k) * 6.2;
      const car = { x: path.xs[i] + path.nx[i] * lat, z: path.zs[i] + path.nz[i] * lat, heading: path.heading[i] + 0.65, speed: 0, yawRate: 0, steer: 0, input: { brake: 0, throttle: 0 } };
      poseCarModel(model, car, 1);
      const scale = k === state.car ? 1.08 : 1;
      model.root.scale.setScalar(scale);
      model.root.position.y = k === state.car ? 0.05 : 0;
      app.stage.scene.add(model.root);
      app.garageModels.push(model.root);
    });
    app.garageFocus = { x: path.xs[i], z: path.zs[i], heading: path.heading[i], selected: state.car };
    app.stage.follow(path.xs[i], path.zs[i]);
  }

  // The camera stands ahead of the parked row, looking back at the noses, aimed low so the cars sit
  // in the top half of the screen above the menu cards.
  function garageCamera(t) {
    const f = app.garageFocus;
    if (!f) return;
    const tx = Math.cos(f.heading);
    const tz = Math.sin(f.heading);
    const sway = Math.sin(t * 0.2) * 2;
    const from = [f.x + tx * 17 - tz * sway, 3.4, f.z + tz * 17 + tx * sway];
    setStaticCamera(cam, from, [f.x + tx * 4, -3.2, f.z + tz * 4], 52);
  }

  // ---- screens ----
  const menus = createMenus(menuRoot, paths, {
    toTitle: () => toTitle(),
    toGarage: () => toGarage(),
    preview: (state) => showGarage(state),
    startRace: (state) => startRace(state),
    resume: () => { app.mode = 'race'; menus.hide(); },
    restart: () => startRace(menus.state),
    menuSound: () => audio.event('menu'),
  });

  function toTitle() {
    app.mode = 'title';
    audio.stopEngine();
    useTrack(0);
    setupRace('elang', { seed: 4, autopilot: true, laps: 99 });
    for (let k = 0; k < 120 * 30; k++) simStep(SIM_STEP, { sound: false });
    hud.show(false);
    menus.title();
  }

  function toGarage() {
    app.mode = 'garage';
    audio.stopEngine();
    hud.show(false);
    showGarage(menus.state);
    menus.garage();
  }

  function startRace(state) {
    audio.unlock();
    app.resultsShown = false;
    if (app.trackIndex !== state.track || !app.stage) useTrack(state.track);
    setupRace(CLASS_ORDER[state.car], { seed: 1 + Math.floor(Math.random() * 1000) });
    menus.hide();
    hud.show(true);
    app.mode = 'race';
    audio.startEngine();
    input.clearTaps();
  }

  // ---- frame loop ----
  let acc = 0;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    app.time += dt;
    tick(dt);
    render();
  }

  function tick(dt) {
    if (app.mode === 'title') {
      acc += dt;
      let n = 0;
      while (acc >= SIM_STEP && n++ < MAX_STEPS_PER_FRAME) { simStep(SIM_STEP, { sound: false }); acc -= SIM_STEP; }
      poseAll(dt);
      const lead = app.race.order ? app.race.order[0] : app.race.cars[0];
      updateChaseCamera(cam, lead, dt, 'far');
      app.stage.follow(lead.x, lead.z);
      if (input.tapped('Enter') || input.tapped('Space')) toGarage();
      return;
    }
    if (app.mode === 'garage') {
      garageCamera(app.time);
      menus.garageKeys(input);
      if (input.tapped('Escape')) toTitle();
      return;
    }
    if (app.mode === 'paused') {
      if (input.tapped('Escape')) { app.mode = 'race'; menus.hide(); }
      return;
    }
    if (app.mode === 'race' || app.mode === 'results') {
      const race = app.race;
      const player = race.player;
      if (app.mode === 'race') {
        if (input.tapped('Escape')) { app.mode = 'paused'; menus.pause(); return; }
        if (input.tapped('KeyC')) app.cameraMode = app.cameraMode === 'chase' ? 'far' : 'chase';
        if (input.tapped('KeyM')) audio.toggleMute();
        if (input.tapped('KeyR') && race.phase === 'racing') resetToTrack(player);
        if (race.phase === 'racing' && !player.finished) input.applyTo(player);
        else if (player.finished) {
          player.input.throttle = 0.2; player.input.brake = 0; player.input.steer = 0; player.input.drift = false; player.input.nitro = false;
        } else {
          input.applyTo(player);
          player.input.steer = 0;
        }
      }
      acc += dt;
      let n = 0;
      while (acc >= SIM_STEP && n++ < MAX_STEPS_PER_FRAME) {
        simStep(SIM_STEP);
        acc -= SIM_STEP;
      }
      if (player.finished && player.driver == null) {
        // After the flag the car coasts on the racing line.
        player.input.steer = 0;
      }
      poseAll(dt);
      updateChaseCamera(cam, player, dt, app.cameraMode);
      app.stage.follow(player.x, player.z);
      hud.update(race);
      audio.updateCar(player);
      if (race.phase === 'finished' && app.mode === 'race') {
        app.finishAt = app.time;
        app.mode = 'results';
      }
      if (app.mode === 'results' && app.time - app.finishAt > 3.2 && !app.resultsShown) {
        app.resultsShown = true;
        hud.show(false);
        audio.stopEngine();
        menus.results(race);
      }
      if (app.mode === 'results' && app.resultsShown && (input.tapped('Enter'))) startRace(menus.state);
    }
  }

  function resetToTrack(car) {
    const path = app.race.path;
    const i = car.trackIndex;
    car.x = path.xs[i];
    car.z = path.zs[i];
    car.heading = path.heading[i];
    car.vx = car.vz = 0;
    car.speed = 0;
  }

  function render() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      cam.camera.aspect = w / h;
      cam.camera.updateProjectionMatrix();
    }
    if (app.stage) renderer.render(app.stage.scene, cam.camera);
  }

  Object.assign(app, {
    useTrack, setupRace, simStep, poseAll, showGarage, garageCamera, toTitle, toGarage, startRace, render, frame, menus, tick,
  });
  menus.state.car = CLASS_ORDER.indexOf('kancil');
  return app;
}
