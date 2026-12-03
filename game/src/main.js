// Boot: create the renderer, input and sound, build the game, then either run the frame loop or,
// with ?shot=<name> in the address, render one screenshot scene (see shots.js).

import { createRenderer } from './stage.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('view');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const renderer = createRenderer(canvas, Boolean(shot));
const input = createInput(window);
const audio = createAudio();
const game = createGame({
  canvas,
  hudRoot: document.getElementById('hud'),
  menuRoot: document.getElementById('menu'),
  renderer,
  input,
  audio,
});

// Handy from the devtools console: lintas.race, lintas.mode.
window.lintas = game;

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

if (shot) {
  document.body.classList.add('shot');
  runShot(shot, game);
} else {
  game.toTitle();
  const loop = (now) => {
    game.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
