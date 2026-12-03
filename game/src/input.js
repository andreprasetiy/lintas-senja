// Keyboard and mouse. Arrows or WASD drive, Space is the handbrake for drifts, Shift (or N) fires
// nitro, Esc pauses, C swaps the camera, R puts the car back on the road, M mutes. With the mouse,
// hold the left button to accelerate and the right button to brake while moving it left and right to
// steer; every menu button is clickable.

export function createInput(target = window) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { active: false, x: 0, left: false, right: false, lastMove: 0 };

  target.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  target.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.lastMove = performance.now();
  });
  window.addEventListener('mousedown', (e) => {
    if (e.target.closest && e.target.closest('button, .card')) return;
    if (e.button === 0) mouse.left = true;
    if (e.button === 2) mouse.right = true;
    mouse.active = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.left = false;
    if (e.button === 2) mouse.right = false;
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  const down = (...codes) => codes.some((c) => keys.has(c));

  return {
    /** True once per key press. */
    tapped(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    clearTaps() {
      pressed.clear();
    },
    /** Writes this frame's driving input onto a car. */
    applyTo(car) {
      const inp = car.input;
      let steer = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0);
      let throttle = down('ArrowUp', 'KeyW') ? 1 : 0;
      let brake = down('ArrowDown', 'KeyS') ? 1 : 0;
      if (mouse.active && (mouse.left || mouse.right)) {
        steer = steer || Math.max(-1, Math.min(1, mouse.x * 1.6));
        if (mouse.left) throttle = 1;
        if (mouse.right) brake = 1;
      }
      inp.steer = steer;
      inp.throttle = throttle;
      inp.brake = brake;
      inp.drift = down('Space');
      inp.nitro = down('ShiftLeft', 'ShiftRight', 'KeyN');
    },
  };
}
