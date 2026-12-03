// The screens around a race: title, garage (pick a car and a circuit), pause and results. Plain DOM
// over the 3D view; every choice works with the mouse or the keyboard.

import { CAR_CLASSES, CLASS_ORDER, GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { TRACKS } from './tracks.js';
import { drawTrackOutline } from './minimap.js';
import { formatTime, bestLap } from './race.js';

function el(tag, cls, parent, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

function statBar(parent, label, value) {
  const row = el('div', 'stat', parent);
  el('span', 'stat-label', row, label);
  const bar = el('span', 'stat-bar', row);
  for (let k = 0; k < 5; k++) el('i', k < value ? 'on' : '', bar);
}

export function createMenus(root, paths, handlers) {
  const state = { car: 0, track: 0 };

  function clear() {
    root.innerHTML = '';
    root.style.display = 'block';
  }

  function hide() {
    root.style.display = 'none';
    root.innerHTML = '';
  }

  function title() {
    clear();
    const wrap = el('div', 'screen title-screen', root);
    const logo = el('div', 'logo', wrap);
    el('div', 'logo-main', logo, GAME_TITLE);
    el('div', 'logo-sub', logo, GAME_SUBTITLE);
    el('div', 'title-tag', wrap, '3 circuits • 3 cars • 5 rivals • drift boost • nitro');
    const go = el('button', 'btn big', wrap, 'START RACE');
    go.onclick = () => handlers.toGarage();
    const help = el('div', 'help', wrap);
    help.innerHTML = '<b>↑ W</b> throttle &nbsp; <b>↓ S</b> brake &nbsp; <b>← → A D</b> steer &nbsp; <b>SPACE</b> drift &nbsp; <b>SHIFT</b> nitro &nbsp; <b>C</b> camera &nbsp; <b>ESC</b> pause<br>Mouse: hold left to drive, right to brake, move to steer';
  }

  function garage() {
    clear();
    const wrap = el('div', 'screen garage', root);
    el('div', 'garage-title', wrap, 'GARAGE');
    const cars = el('div', 'cards cars', wrap);
    CLASS_ORDER.forEach((id, k) => {
      const spec = CAR_CLASSES[id];
      const card = el('div', `card${k === state.car ? ' sel' : ''}`, cars);
      el('div', 'card-name', card, spec.name);
      el('div', 'card-blurb', card, spec.blurb);
      statBar(card, 'SPEED', spec.stats.speed);
      statBar(card, 'ACCEL', spec.stats.accel);
      statBar(card, 'GRIP', spec.stats.grip);
      statBar(card, 'DRIFT', spec.stats.drift);
      card.onclick = () => { state.car = k; handlers.menuSound(); garage(); handlers.preview(state); };
    });
    const tracks = el('div', 'cards tracks', wrap);
    TRACKS.forEach((def, k) => {
      const card = el('div', `card track-card${k === state.track ? ' sel' : ''}`, tracks);
      const c = el('canvas', 'track-outline', card);
      c.width = 150;
      c.height = 150;
      drawTrackOutline(c.getContext('2d'), paths[k], 150, { pad: 12, edgeWidth: 8, roadWidth: 4 });
      const info = el('div', 'track-info', card);
      el('div', 'card-name', info, def.name);
      el('div', 'card-blurb', info, def.tagline);
      el('div', 'card-meta', info, `${(paths[k].length / 1000).toFixed(2)} km • ${paths[k].corners.length} corners`);
      card.onclick = () => { state.track = k; handlers.menuSound(); garage(); handlers.preview(state); };
    });
    const row = el('div', 'garage-actions', wrap);
    const back = el('button', 'btn', row, 'BACK');
    back.onclick = () => handlers.toTitle();
    const go = el('button', 'btn big', row, 'RACE  ▶');
    go.onclick = () => handlers.startRace(state);
    el('div', 'hint', wrap, '← → car • ↑ ↓ circuit • ENTER race');
  }

  function pause() {
    clear();
    const wrap = el('div', 'screen pause', root);
    el('div', 'garage-title', wrap, 'PAUSED');
    const resume = el('button', 'btn big', wrap, 'RESUME');
    resume.onclick = () => handlers.resume();
    const restart = el('button', 'btn', wrap, 'RESTART');
    restart.onclick = () => handlers.restart();
    const quit = el('button', 'btn', wrap, 'GARAGE');
    quit.onclick = () => handlers.toGarage();
  }

  function results(race) {
    clear();
    const wrap = el('div', 'screen results', root);
    const p = race.player;
    const place = p.place;
    el('div', 'results-place', wrap, place === 1 ? 'YOU WIN!' : `${place}${place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'} PLACE`);
    el('div', 'results-track', wrap, `${race.path.def.name} • ${race.laps} laps`);
    const table = el('div', 'results-table', wrap);
    const head = el('div', 'rt-row rt-head', table);
    ['POS', 'DRIVER', 'CAR', 'TIME', 'BEST LAP'].forEach((h) => el('span', '', head, h));
    const order = race.order || race.cars;
    order.forEach((car, i) => {
      const row = el('div', `rt-row${car.isPlayer ? ' me' : ''}`, table);
      el('span', 'rt-pos', row, String(i + 1));
      const name = el('span', 'rt-name', row);
      const chip = el('i', 'chip', name);
      chip.style.background = `#${car.livery.body.toString(16).padStart(6, '0')}`;
      name.appendChild(document.createTextNode(car.livery.name));
      el('span', '', row, car.spec.name);
      el('span', '', row, car.finished ? formatTime(car.finishTime) : 'running');
      el('span', '', row, formatTime(bestLap(car)));
    });
    const laps = el('div', 'results-laps', wrap);
    p.lapTimes.forEach((t, k) => el('span', '', laps, `LAP ${k + 1}  ${formatTime(t)}`));
    const row = el('div', 'garage-actions', wrap);
    const again = el('button', 'btn big', row, 'RACE AGAIN');
    again.onclick = () => handlers.restart();
    const garageBtn = el('button', 'btn', row, 'GARAGE');
    garageBtn.onclick = () => handlers.toGarage();
  }

  return {
    state,
    title,
    garage,
    pause,
    results,
    hide,
    /** Keyboard navigation for the garage. */
    garageKeys(input) {
      let moved = false;
      if (input.tapped('ArrowLeft') || input.tapped('KeyA')) { state.car = (state.car + 2) % 3; moved = true; }
      if (input.tapped('ArrowRight') || input.tapped('KeyD')) { state.car = (state.car + 1) % 3; moved = true; }
      if (input.tapped('ArrowUp') || input.tapped('KeyW')) { state.track = (state.track + 2) % 3; moved = true; }
      if (input.tapped('ArrowDown') || input.tapped('KeyS')) { state.track = (state.track + 1) % 3; moved = true; }
      if (moved) { handlers.menuSound(); garage(); handlers.preview(state); }
      if (input.tapped('Enter') || input.tapped('Space')) handlers.startRace(state);
    },
  };
}
