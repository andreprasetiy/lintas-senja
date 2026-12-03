// Tyre smoke, skid marks, sparks and boost flames. Smoke and sparks are pooled sprites; skid marks
// are a ring buffer of dark quads laid on the road under the rear wheels while a car slides.

import * as THREE from 'three';
import { puffTexture } from './textures.js';

const SMOKE_MAX = 260;
const SKID_MAX = 3000;
const SPARK_MAX = 120;

export function createEffects(parent, night) {
  // Everything lives in one group so a new race can drop the old effects in one call.
  const scene = new THREE.Group();
  parent.add(scene);
  const puff = puffTexture();
  const smoke = [];
  for (let k = 0; k < SMOKE_MAX; k++) {
    const mat = new THREE.SpriteMaterial({ map: puff, color: night ? 0x9a92b0 : 0xeeeeee, transparent: true, opacity: 0, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    smoke.push({ sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grow: 1 });
  }
  const sparks = [];
  for (let k = 0; k < SPARK_MAX; k++) {
    const mat = new THREE.SpriteMaterial({ color: 0xffc04a, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.18, 0.18, 1);
    sprite.visible = false;
    scene.add(sprite);
    sparks.push({ sprite, life: 0, vx: 0, vy: 0, vz: 0 });
  }

  const skidPos = new Float32Array(SKID_MAX * 4 * 3);
  const skidAlpha = new Float32Array(SKID_MAX * 4);
  const skidIdx = [];
  for (let q = 0; q < SKID_MAX; q++) {
    const a = q * 4;
    skidIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const skidGeo = new THREE.BufferGeometry();
  skidGeo.setAttribute('position', new THREE.BufferAttribute(skidPos, 3));
  skidGeo.setAttribute('alpha', new THREE.BufferAttribute(skidAlpha, 1));
  skidGeo.setIndex(skidIdx);
  const skidMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.04,0.04,0.05, vA); }',
  });
  const skidMesh = new THREE.Mesh(skidGeo, skidMat);
  skidMesh.frustumCulled = false;
  skidMesh.renderOrder = 1;
  scene.add(skidMesh);

  const flameGeo = new THREE.ConeGeometry(0.22, 1.4, 8);
  flameGeo.rotateZ(Math.PI / 2);
  flameGeo.translate(-0.7, 0, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });

  return {
    group: scene,
    smoke, sparks, skidPos, skidAlpha, skidGeo, skidCursor: 0, lastMark: new Map(), flameGeo, flameMat, flames: new Map(), scene, smokeCursor: 0, sparkCursor: 0,
  };
}

function rearWheels(car) {
  const fx = Math.cos(car.heading);
  const fz = Math.sin(car.heading);
  const back = car.spec.length * 0.32;
  const half = car.spec.width * 0.45;
  return [-1, 1].map((side) => ({
    x: car.x - fx * back + -fz * half * side,
    z: car.z - fz * back + fx * half * side,
  }));
}

function emitSmoke(fx, x, z, amount, rng) {
  const p = fx.smoke[fx.smokeCursor];
  fx.smokeCursor = (fx.smokeCursor + 1) % fx.smoke.length;
  p.life = p.max = 0.9 + rng() * 0.9;
  p.sprite.position.set(x, 0.4, z);
  p.vx = (rng() - 0.5) * 2;
  p.vz = (rng() - 0.5) * 2;
  p.vy = 0.8 + rng() * 1.2;
  p.grow = 0.8 + amount * 1.2;
  p.sprite.scale.set(0.9, 0.9, 1);
  p.sprite.visible = true;
}

function emitSparks(fx, x, z, rng) {
  for (let k = 0; k < 6; k++) {
    const p = fx.sparks[fx.sparkCursor];
    fx.sparkCursor = (fx.sparkCursor + 1) % fx.sparks.length;
    p.life = 0.25 + rng() * 0.3;
    p.sprite.position.set(x, 0.5, z);
    p.vx = (rng() - 0.5) * 14;
    p.vz = (rng() - 0.5) * 14;
    p.vy = 2 + rng() * 5;
    p.sprite.visible = true;
  }
}

function addSkidQuad(fx, key, x, z, alpha) {
  const last = fx.lastMark.get(key);
  fx.lastMark.set(key, { x, z });
  if (!last) return;
  const dx = x - last.x;
  const dz = z - last.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05 || len > 4) return;
  const nx = (-dz / len) * 0.17;
  const nz = (dx / len) * 0.17;
  const q = fx.skidCursor;
  fx.skidCursor = (fx.skidCursor + 1) % SKID_MAX;
  const o = q * 12;
  const y = 0.045;
  fx.skidPos.set([last.x - nx, y, last.z - nz, last.x + nx, y, last.z + nz, x - nx, y, z - nz, x + nx, y, z + nz], o);
  fx.skidAlpha.set([alpha, alpha, alpha, alpha], q * 4);
  fx.skidGeo.attributes.position.needsUpdate = true;
  fx.skidGeo.attributes.alpha.needsUpdate = true;
}

/** Called every frame with the cars: emits from sliding tyres and walls, ages the particles. */
export function updateEffects(fx, cars, dt, rng) {
  for (const car of cars) {
    const sliding = car.slip > 2.6 || (car.drifting && car.speed > 10);
    const wheels = rearWheels(car);
    wheels.forEach((w, k) => {
      const key = `${car.id}:${k}`;
      if (sliding && !car.offroad) addSkidQuad(fx, key, w.x, w.z, Math.min(0.55, 0.18 + car.slip * 0.04));
      else fx.lastMark.delete(key);
      const rate = sliding ? Math.min(1, car.slip / 8 + (car.drifting ? 0.5 : 0)) : car.offroad && car.speed > 8 ? 0.4 : 0;
      if (rate > 0 && rng() < rate * dt * 22) emitSmoke(fx, w.x, w.z, rate, rng);
    });
    if (car.scrape > 0.2 && rng() < 0.5) emitSparks(fx, car.x, car.z, rng);

    // Boost flames out of the exhaust.
    let flame = fx.flames.get(car.id);
    const boosting = car.boostTime > 0 || car.usingNitro;
    if (boosting && !flame) {
      flame = new THREE.Mesh(fx.flameGeo, fx.flameMat);
      fx.scene.add(flame);
      fx.flames.set(car.id, flame);
    }
    if (flame) {
      flame.visible = boosting;
      if (boosting) {
        const back = car.spec.length * 0.5;
        flame.position.set(car.x - Math.cos(car.heading) * back, 0.6, car.z - Math.sin(car.heading) * back);
        flame.rotation.set(0, -car.heading, 0);
        flame.scale.set(0.8 + rng() * 0.6, 1, 1);
      }
    }
  }
  for (const p of fx.smoke) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sprite.visible = false; continue; }
    const f = p.life / p.max;
    p.sprite.position.x += p.vx * dt;
    p.sprite.position.y += p.vy * dt;
    p.sprite.position.z += p.vz * dt;
    const s = 0.9 + (1 - f) * p.grow * 2.2;
    p.sprite.scale.set(s, s, 1);
    p.sprite.material.opacity = 0.32 * f;
  }
  for (const p of fx.sparks) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sprite.visible = false; continue; }
    p.vy -= 20 * dt;
    p.sprite.position.x += p.vx * dt;
    p.sprite.position.y = Math.max(0.05, p.sprite.position.y + p.vy * dt);
    p.sprite.position.z += p.vz * dt;
  }
}
