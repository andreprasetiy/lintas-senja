// Low-poly car bodies built from boxes and cylinders, one silhouette per class so the cars read
// apart at a glance: Kancil a short tall hatch, Banteng a long low grand tourer with a long bonnet,
// Elang a flat prototype with a cockpit bubble and a big rear wing. Each faces +X.

import * as THREE from 'three';

const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14);
wheelGeo.rotateX(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 8);
rimGeo.rotateX(Math.PI / 2);
const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.8, roughness: 0.3 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, metalness: 0.6, roughness: 0.15 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.7 });
const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 1.6 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x9a0d0d, emissive: 0xff2020, emissiveIntensity: 1.2 });

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** A wedge (box with a sloped top), for windscreens and noses. */
function wedge(len, hFront, hBack, width, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(len, 0);
  shape.lineTo(len, hFront);
  shape.lineTo(0, hBack);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(-len / 2, 0, -width / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

function addWheels(group, base, track, x0, x1, y = 0.36) {
  const wheels = [];
  for (const x of [x0, x1]) {
    for (const side of [-1, 1]) {
      const w = new THREE.Group();
      const tyre = new THREE.Mesh(wheelGeo, tyreMat);
      tyre.castShadow = true;
      w.add(tyre, new THREE.Mesh(rimGeo, rimMat));
      w.position.set(x, y, side * track);
      group.add(w);
      wheels.push({ mesh: w, front: x === x1 });
    }
  }
  return wheels;
}

function paint(color) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.32 });
}

function buildKancil(body, stripe) {
  const g = new THREE.Group();
  g.add(box(3.7, 0.7, 1.75, body, 0, 0.72, 0));
  g.add(box(2.1, 0.62, 1.6, body, -0.45, 1.36, 0));
  const screen = wedge(0.7, 0.62, 0.02, 1.56, glassMat);
  screen.position.set(0.95, 1.05, 0);
  g.add(screen);
  g.add(box(2.12, 0.42, 1.62, glassMat, -0.45, 1.38, 0));
  g.add(box(2.2, 0.08, 1.66, body, -0.45, 1.69, 0));
  g.add(box(3.72, 0.16, 0.4, stripe, 0, 1.08, 0));
  g.add(box(0.5, 0.1, 1.7, darkMat, -1.6, 1.74, 0));
  g.add(box(0.08, 0.18, 1.3, lightMat, 1.86, 0.86, 0));
  g.add(box(0.08, 0.16, 1.4, tailMat, -1.86, 0.94, 0));
  const wheels = addWheels(g, body, 0.82, -1.2, 1.2);
  return { group: g, wheels };
}

function buildBanteng(body, stripe) {
  const g = new THREE.Group();
  g.add(box(4.6, 0.55, 1.96, body, 0, 0.62, 0));
  const nose = wedge(1.6, 0.25, 0.5, 1.94, body);
  nose.position.set(1.6, 0.88, 0);
  g.add(nose);
  g.add(box(1.7, 0.5, 1.6, glassMat, -0.65, 1.12, 0));
  const back = wedge(1.1, 0.5, 0.05, 1.6, glassMat);
  back.rotation.y = Math.PI;
  back.position.set(-1.95, 0.88, 0);
  g.add(back);
  g.add(box(1.75, 0.07, 1.62, body, -0.65, 1.4, 0));
  g.add(box(4.62, 0.06, 0.32, stripe, 0, 0.91, 0.25));
  g.add(box(4.62, 0.06, 0.32, stripe, 0, 0.91, -0.25));
  g.add(box(0.3, 0.12, 2.0, darkMat, -2.25, 1.0, 0));
  g.add(box(0.08, 0.12, 1.5, lightMat, 2.31, 0.78, 0));
  g.add(box(0.08, 0.14, 1.7, tailMat, -2.31, 0.78, 0));
  const wheels = addWheels(g, body, 0.9, -1.45, 1.45);
  return { group: g, wheels };
}

function buildElang(body, stripe) {
  const g = new THREE.Group();
  g.add(box(4.4, 0.4, 1.9, body, 0, 0.5, 0));
  const nose = wedge(1.4, 0.12, 0.38, 1.5, body);
  nose.position.set(1.7, 0.7, 0);
  g.add(nose);
  g.add(box(1.3, 0.45, 0.95, glassMat, 0.1, 0.92, 0));
  g.add(box(1.5, 0.5, 0.35, body, -1.2, 0.9, 0.65));
  g.add(box(1.5, 0.5, 0.35, body, -1.2, 0.9, -0.65));
  g.add(box(0.2, 0.9, 0.08, darkMat, -2.0, 1.25, 0.55));
  g.add(box(0.2, 0.9, 0.08, darkMat, -2.0, 1.25, -0.55));
  g.add(box(0.7, 0.07, 2.1, stripe, -2.05, 1.7, 0));
  g.add(box(0.75, 0.25, 0.04, body, -2.05, 1.6, 1.06));
  g.add(box(0.75, 0.25, 0.04, body, -2.05, 1.6, -1.06));
  g.add(box(2.8, 0.05, 0.28, stripe, 0.4, 0.71, 0));
  g.add(box(0.08, 0.1, 1.2, lightMat, 2.37, 0.62, 0));
  g.add(box(0.08, 0.1, 1.6, tailMat, -2.2, 0.62, 0));
  const wheels = addWheels(g, body, 0.88, -1.4, 1.35);
  return { group: g, wheels };
}

const BUILDERS = { kancil: buildKancil, banteng: buildBanteng, elang: buildElang };

/**
 * Builds a car's 3D model from its class id and livery. Returns the root group (to place) and the
 * wheels (to spin and steer), plus a soft blob shadow for cheap contact under the car.
 */
export function buildCarModel(classId, livery) {
  const body = paint(livery.body);
  const stripe = paint(livery.stripe);
  const { group, wheels } = BUILDERS[classId](body, stripe);
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(group);
  root.add(tilt);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 2.6),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  root.add(blob);
  return { root, tilt, wheels, spin: 0 };
}

/** Places a car model at its simulated position, with body roll, pitch and wheels turning. */
export function poseCarModel(model, car, dt) {
  model.root.position.set(car.x, 0, car.z);
  model.root.rotation.y = -car.heading;
  const roll = Math.max(-0.09, Math.min(0.09, -car.yawRate * car.speed * 0.0045));
  const pitch = Math.max(-0.04, Math.min(0.04, (car.input.brake ? 0.03 : 0) - (car.input.throttle && car.speed < 30 ? 0.015 : 0)));
  model.tilt.rotation.x += (roll - model.tilt.rotation.x) * Math.min(1, dt * 8);
  model.tilt.rotation.z += (pitch - model.tilt.rotation.z) * Math.min(1, dt * 8);
  model.spin -= (car.speed / 0.36) * dt;
  for (const w of model.wheels) {
    w.mesh.rotation.z = model.spin;
    w.mesh.rotation.y = w.front ? -car.steer * 0.45 : 0;
  }
}
