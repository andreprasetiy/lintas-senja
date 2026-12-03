// The race HUD, all in the corners so the road stays clear: lap counter and lap times top left,
// the running order tower under it, position top right, minimap bottom left, speedometer with the
// nitro and drift-boost gauges bottom right, and big centre calls (countdown, FINAL LAP, BOOST).
// A full-screen canvas draws speed lines when the car is flat out.

import { KMH } from './config.js';
import { createMinimap } from './minimap.js';
import { displayLap, formatTime, bestLap } from './race.js';

const ORDINAL = ['', 'st', 'nd', 'rd'];
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ORDINAL[n % 10] || 'th'}`;

function el(tag, cls, parent, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

export function createHud(root) {
  root.innerHTML = '';
  const lapBox = el('div', 'hud-box hud-lap', root);
  el('div', 'hud-label', lapBox, 'LAP');
  const lapNum = el('div', 'hud-lap-num', lapBox, '1/3');
  const lapTime = el('div', 'hud-lap-time', lapBox, '0:00.00');
  const lapBest = el('div', 'hud-lap-best', lapBox, 'BEST -:--.--');

  const tower = el('div', 'hud-box hud-tower', root);

  const posBox = el('div', 'hud-box hud-pos', root);
  el('div', 'hud-label', posBox, 'POS');
  const posNum = el('div', 'hud-pos-num', posBox, '6');
  const posOf = el('div', 'hud-pos-of', posBox, '/6');

  const mapWrap = el('div', 'hud-box hud-map', root);
  const mapCanvas = el('canvas', '', mapWrap);
  mapCanvas.width = 230;
  mapCanvas.height = 230;
  const trackName = el('div', 'hud-map-name', mapWrap, '');
  const minimap = createMinimap(mapCanvas);

  const speedBox = el('div', 'hud-speed', root);
  const dial = el('canvas', 'hud-dial', speedBox);
  dial.width = 260;
  dial.height = 260;
  const speedNum = el('div', 'hud-speed-num', speedBox, '0');
  el('div', 'hud-speed-unit', speedBox, 'km/h');
  const gear = el('div', 'hud-gear', speedBox, 'N');
  const nitroBar = el('div', 'hud-bar hud-nitro', speedBox);
  const nitroFill = el('div', 'hud-bar-fill', nitroBar);
  el('span', 'hud-bar-label', nitroBar, 'NITRO');
  const driftBar = el('div', 'hud-bar hud-drift', speedBox);
  const driftFill = el('div', 'hud-bar-fill', driftBar);
  el('span', 'hud-bar-label', driftBar, 'DRIFT');

  const call = el('div', 'hud-call', root, '');
  const sub = el('div', 'hud-call-sub', root, '');
  const lines = el('canvas', 'hud-lines', root);

  let callUntil = 0;
  let towerKey = '';

  function drawDial(kmh, maxKmh, boosting) {
    const g = dial.getContext('2d');
    const w = dial.width;
    const cx = w / 2;
    const cy = w / 2;
    const r = w / 2 - 14;
    g.clearRect(0, 0, w, w);
    const a0 = Math.PI * 0.75;
    const a1 = Math.PI * 2.25;
    g.lineCap = 'round';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(10,12,20,0.75)';
    g.beginPath();
    g.arc(cx, cy, r, a0, a1);
    g.stroke();
    const frac = Math.min(1, kmh / maxKmh);
    const grad = g.createLinearGradient(0, w, w, 0);
    grad.addColorStop(0, '#36d6ff');
    grad.addColorStop(0.6, '#ffd23a');
    grad.addColorStop(1, '#ff3b2f');
    g.strokeStyle = boosting ? '#7ff0ff' : grad;
    g.lineWidth = 12;
    g.beginPath();
    g.arc(cx, cy, r, a0, a0 + (a1 - a0) * frac);
    g.stroke();
    g.fillStyle = '#e9ecf5';
    g.font = 'bold 15px "Trebuchet MS", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let v = 0; v <= maxKmh; v += 40) {
      const a = a0 + (a1 - a0) * (v / maxKmh);
      g.fillText(String(v), cx + Math.cos(a) * (r - 28), cy + Math.sin(a) * (r - 28));
    }
    const na = a0 + (a1 - a0) * frac;
    g.strokeStyle = '#ff4a3a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(na) * (r - 10), cy + Math.sin(na) * (r - 10));
    g.stroke();
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  }

  function drawLines(speedFrac, boosting, time) {
    const w = (lines.width = lines.clientWidth || window.innerWidth);
    const h = (lines.height = lines.clientHeight || window.innerHeight);
    const g = lines.getContext('2d');
    g.clearRect(0, 0, w, h);
    const strength = Math.max(0, speedFrac - 0.7) / 0.3 + (boosting ? 0.8 : 0);
    if (strength <= 0) return;
    const cx = w / 2;
    const cy = h * 0.46;
    const count = Math.round(40 * Math.min(1.6, strength));
    for (let k = 0; k < count; k++) {
      const seed = Math.sin(k * 91.7 + Math.floor(time * 24) * 13.1) * 43758.5;
      const rnd = seed - Math.floor(seed);
      const a = (k / count) * Math.PI * 2 + rnd * 0.3;
      const r0 = Math.max(w, h) * (0.32 + rnd * 0.2);
      const len = 60 + rnd * 160 * strength;
      g.strokeStyle = boosting ? `rgba(150,240,255,${0.18 * Math.min(1.5, strength)})` : `rgba(255,255,255,${0.14 * Math.min(1.5, strength)})`;
      g.lineWidth = 1.5 + rnd * 2.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7);
      g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len) * 0.7);
      g.stroke();
    }
  }

  function updateTower(race) {
    const order = race.order || race.cars;
    const leader = order[0];
    const key = order.map((c) => c.id).join(',') + Math.floor(race.time * 2);
    if (key === towerKey) return;
    towerKey = key;
    tower.innerHTML = '';
    order.forEach((car, i) => {
      const row = el('div', `hud-tower-row${car.isPlayer ? ' me' : ''}`, tower);
      el('span', 'hud-tower-pos', row, String(i + 1));
      const chip = el('span', 'hud-tower-chip', row);
      chip.style.background = `#${car.livery.body.toString(16).padStart(6, '0')}`;
      el('span', 'hud-tower-name', row, car.livery.name);
      let gap = '';
      if (i === 0) gap = car.finished ? 'FIN' : 'LEADER';
      else if (car.finished) gap = `+${(car.finishTime - leader.finishTime).toFixed(1)}`;
      else {
        const metres = leader.distance - car.distance;
        gap = `+${(metres / Math.max(20, Math.abs(leader.speed))).toFixed(1)}`;
      }
      el('span', 'hud-tower-gap', row, gap);
    });
  }

  return {
    setTrack(path) {
      minimap.setTrack(path);
      trackName.textContent = path.def.name.toUpperCase();
    },
    show(on) {
      root.style.display = on ? 'block' : 'none';
    },
    callout(text, subText = '', seconds = 1.4, now = performance.now() / 1000, { high = false } = {}) {
      call.textContent = text;
      sub.textContent = subText;
      call.classList.toggle('high', high);
      sub.classList.toggle('high', high);
      call.classList.remove('pop');
      void call.offsetWidth;
      call.classList.add('pop');
      callUntil = now + seconds;
    },
    update(race, now = performance.now() / 1000) {
      const p = race.player;
      const kmh = Math.max(0, Math.round(p.speed * KMH));
      lapNum.textContent = `${displayLap(race, p)}/${race.laps}`;
      const running = race.phase === 'countdown' ? 0 : p.finished ? p.lapTimes[p.lapTimes.length - 1] : race.time - p.lapStart;
      lapTime.textContent = formatTime(running);
      lapBest.textContent = `BEST ${formatTime(bestLap(p))}`;
      posNum.textContent = ordinal(p.place);
      posOf.textContent = `/${race.cars.length}`;
      speedNum.textContent = String(kmh);
      const gearNo = p.speed < -0.5 ? 'R' : p.speed < 1 ? 'N' : String(Math.min(6, 1 + Math.floor(kmh / 42)));
      gear.textContent = gearNo;
      const boosting = p.boostTime > 0 || p.usingNitro;
      drawDial(kmh, 280, boosting);
      nitroFill.style.width = `${Math.round(p.nitro * 100)}%`;
      driftFill.style.width = `${Math.round(Math.min(1, p.driftCharge) * 100)}%`;
      driftBar.classList.toggle('ready', p.driftCharge > 0.5);
      minimap.draw(race.cars, p);
      updateTower(race);
      drawLines(Math.max(0, p.speed) / 60, boosting, now);
      if (now > callUntil) {
        call.textContent = '';
        sub.textContent = '';
      }
    },
  };
}
