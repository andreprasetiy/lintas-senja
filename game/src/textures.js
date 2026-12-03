// Every texture is painted at start-up on a canvas: asphalt, kerbs, the chequered line, barrier
// boards, banners, building windows and neon signs. Nothing is loaded from a file or the network.

import * as THREE from 'three';
import { createRandom } from './random.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { repeat = false, srgb = true, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

/** Road surface: one road width across (u), 16 m along (v), with edge lines and a dashed centre. */
export function asphaltTexture(night) {
  const [c, g] = canvas(256, 512);
  const rng = createRandom(7);
  g.fillStyle = night ? '#2b2933' : '#4a4a4f';
  g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9000; i++) {
    const v = rng.range(night ? 30 : 55, night ? 70 : 105) | 0;
    g.fillStyle = `rgba(${v},${v},${v + 4},${rng.range(0.25, 0.6)})`;
    g.fillRect(rng.range(0, 256), rng.range(0, 512), rng.range(1, 3), rng.range(1, 3));
  }
  // Darker racing line worn into the middle third.
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.2, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.16)');
  grad.addColorStop(0.8, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#f1efe6';
  g.fillRect(8, 0, 6, 512);
  g.fillRect(242, 0, 6, 512);
  g.fillStyle = night ? '#ffd24a' : '#f1efe6';
  g.fillRect(125, 0, 6, 220);
  return toTexture(c, { repeat: true });
}

/** Red and white kerb blocks. */
export function kerbTexture() {
  const [c, g] = canvas(64, 128);
  g.fillStyle = '#e8e4da';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#d42a2a';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, 60, 64, 4);
  g.fillRect(0, 124, 64, 4);
  return toTexture(c, { repeat: true });
}

/** Chequered flag pattern for the start/finish line. */
export function checkerTexture() {
  const [c, g] = canvas(256, 64);
  const size = 16;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#f5f5f0';
      g.fillRect(x * size, y * size, size, size);
    }
  }
  return toTexture(c, { repeat: false });
}

/** Barrier boards: alternating panels with the game's sponsor-free stripes. */
export function barrierTexture(colorA, colorB) {
  const [c, g] = canvas(256, 64);
  g.fillStyle = colorA;
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = colorB;
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.moveTo(i * 32, 64);
    g.lineTo(i * 32 + 16, 64);
    g.lineTo(i * 32 + 32, 0);
    g.lineTo(i * 32 + 16, 0);
    g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 58, 256, 6);
  return toTexture(c, { repeat: true });
}

/** A banner with text, as on the start gantry or a trackside board. */
export function bannerTexture(text, { bg = '#14161f', fg = '#ffcf3f', w = 1024, h = 128, font = 'italic 900 84px "Trebuchet MS", Arial, sans-serif', accent = '#e8442f' } = {}) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = accent;
  g.fillRect(0, 0, w, 10);
  g.fillRect(0, h - 10, w, 10);
  g.font = font;
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4, w - 40);
  return toTexture(c);
}

/** Brake marker board: a big number on a white board with a red edge. */
export function brakeBoardTexture(metres) {
  const [c, g] = canvas(128, 160);
  g.fillStyle = '#f4f2ea';
  g.fillRect(0, 0, 128, 160);
  g.strokeStyle = '#d42a2a';
  g.lineWidth = 12;
  g.strokeRect(6, 6, 116, 148);
  g.fillStyle = '#111';
  g.font = '900 64px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(metres), 64, 84);
  return toTexture(c);
}

/** Building facade with lit and dark windows (emissive map at night). */
export function windowsTexture(seed, night) {
  const [c, g] = canvas(128, 256);
  const rng = createRandom(seed);
  g.fillStyle = night ? '#0d0b16' : '#9aa3ad';
  g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 256; y += 16) {
    for (let x = 6; x < 128; x += 14) {
      const lit = rng.next() < (night ? 0.55 : 0.1);
      if (night) g.fillStyle = lit ? rng.pick(['#ffd27a', '#9fe8ff', '#ff9ad5', '#fff3c4']) : '#1b1828';
      else g.fillStyle = lit ? '#e8f4ff' : '#4d5965';
      g.fillRect(x, y, 9, 10);
    }
  }
  return toTexture(c, { repeat: true });
}

/** Neon shop sign: glowing text on black, used as an emissive map. */
export function neonSignTexture(text, color) {
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#05040a';
  g.fillRect(0, 0, 512, 128);
  g.font = 'italic 900 78px "Trebuchet MS", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = 24;
  g.fillStyle = color;
  g.fillText(text, 256, 68);
  g.shadowBlur = 0;
  g.fillStyle = '#ffffff';
  g.globalAlpha = 0.65;
  g.fillText(text, 256, 68);
  return toTexture(c);
}

/** Soft round puff for tyre smoke and dust. */
export function puffTexture() {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return toTexture(c, { srgb: false });
}

/** Grass or sand ground with soft noise, tiled. */
export function groundTexture(color, seed) {
  const [c, g] = canvas(256, 256);
  const rng = createRandom(seed);
  const base = new THREE.Color(color);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const k = rng.range(-0.12, 0.12);
    const col = base.clone().offsetHSL(rng.range(-0.02, 0.02), 0, k);
    g.fillStyle = `#${col.getHexString()}`;
    g.globalAlpha = 0.5;
    g.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(2, 7), rng.range(2, 7));
  }
  g.globalAlpha = 1;
  return toTexture(c, { repeat: true });
}
