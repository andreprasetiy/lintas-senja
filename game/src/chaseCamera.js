// Chase camera: sits behind and above the car, swings wide in a drift, widens its field of view with
// speed and shakes on impacts. Smoothing uses 1 - exp(-rate * dt) so it feels the same at any frame
// rate; the shake is a trauma value that decays and is squared before use.

import * as THREE from 'three';
import { CAMERA } from './config.js';

export function createChaseCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(CAMERA.fovBase, aspect, 0.3, 2600);
  return {
    camera,
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    trauma: 0,
    time: 0,
    swing: 0,
    snapped: false,
  };
}

/** Adds shake (0..1), as from a wall hit or a bump. */
export function addTrauma(cam, amount) {
  cam.trauma = Math.min(1, cam.trauma + amount);
}

/** Moves the camera after the car moved. `mode` is 'chase' or 'far'. */
export function updateChaseCamera(cam, car, dt, mode = 'chase') {
  cam.time += dt;
  const far = mode === 'far';
  const dist = far ? CAMERA.distance * 1.8 : CAMERA.distance;
  const height = far ? CAMERA.height * 2.4 : CAMERA.height;
  // In a slide the camera follows the direction of travel, not the nose, so the drift angle shows.
  const travel = Math.atan2(car.vz, car.vx);
  let diff = travel - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const swingTarget = car.speed > 5 ? Math.max(-0.6, Math.min(0.6, diff * 0.7)) : 0;
  cam.swing += (swingTarget - cam.swing) * (1 - Math.exp(-4 * dt));
  const ang = car.heading + cam.swing;
  const back = new THREE.Vector3(car.x - Math.cos(ang) * dist, height, car.z - Math.sin(ang) * dist);
  const ahead = new THREE.Vector3(car.x + Math.cos(car.heading) * CAMERA.lookAhead, 1.1, car.z + Math.sin(car.heading) * CAMERA.lookAhead);
  if (!cam.snapped) {
    cam.pos.copy(back);
    cam.look.copy(ahead);
    cam.snapped = true;
  }
  const k = 1 - Math.exp(-CAMERA.follow * dt);
  cam.pos.lerp(back, k);
  cam.look.lerp(ahead, 1 - Math.exp(-12 * dt));

  const speedFrac = Math.min(1, Math.max(0, car.speed) / 60);
  const boost = car.boostTime > 0 || car.usingNitro ? 6 : 0;
  const fov = CAMERA.fovBase + (CAMERA.fovFast - CAMERA.fovBase) * speedFrac * speedFrac + boost;
  cam.camera.fov += (fov - cam.camera.fov) * (1 - Math.exp(-5 * dt));
  cam.camera.updateProjectionMatrix();

  cam.trauma = Math.max(0, cam.trauma - dt * 1.4);
  const shake = cam.trauma * cam.trauma;
  const t = cam.time * 31;
  const jitter = new THREE.Vector3(Math.sin(t) * 0.35, Math.sin(t * 1.3 + 2) * 0.25, Math.cos(t * 0.9) * 0.35).multiplyScalar(shake);
  // A faint rumble at top speed.
  const rumble = speedFrac > 0.75 ? (speedFrac - 0.75) * 0.06 : 0;
  jitter.y += Math.sin(cam.time * 53) * rumble;

  cam.camera.position.copy(cam.pos).add(jitter);
  cam.camera.lookAt(cam.look);
}

/** Places the camera at a fixed spot looking at a point, for menus and screenshots. */
export function setStaticCamera(cam, from, to, fov = 55) {
  cam.camera.position.set(from[0], from[1], from[2]);
  cam.camera.fov = fov;
  cam.camera.updateProjectionMatrix();
  cam.camera.lookAt(to[0], to[1], to[2]);
  cam.snapped = false;
}
