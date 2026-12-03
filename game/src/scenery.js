// What stands around each circuit, kept clear of the road: rice terraces, palms and stilt huts at
// dusk; a beach, the sea and a smoking volcano on the coast; towers, street lamps and neon signs in
// the city at night. Repeated props are instanced so the frame stays cheap.

import * as THREE from 'three';
import { WALL_VERGE } from './config.js';
import { distanceToTrack } from './trackPath.js';
import { windowsTexture, neonSignTexture } from './textures.js';
import { createRandom } from './random.js';

const NEON_WORDS = [['SATE 24 JAM', '#ff4fb8'], ['KOPI SENJA', '#4ff0ff'], ['WARUNG LAJU', '#ffd84f'], ['BENGKEL TURBO', '#7dff6a'], ['MARTABAK', '#ff8a3d']];

function scatter(path, rng, count, minGap, maxGap, test = () => true) {
  const out = [];
  const b = path.bounds;
  const pad = maxGap;
  let tries = 0;
  while (out.length < count && tries < count * 40) {
    tries++;
    const x = rng.range(b.minX - pad, b.maxX + pad);
    const z = rng.range(b.minZ - pad, b.maxZ + pad);
    const d = distanceToTrack(path, x, z, 4);
    if (d < minGap || d > maxGap) continue;
    if (!test(x, z, d)) continue;
    out.push({ x, z, d });
  }
  return out;
}

function instanced(geo, mat, items, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  items.forEach((it, k) => {
    const { y = 0, scale = 1, rot = 0, sx = scale, sy = scale, sz = scale } = place(it, k);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    s.set(sx, sy, sz);
    p.set(it.x, y, it.z);
    m.compose(p, q, s);
    mesh.setMatrixAt(k, m);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function palms(path, rng, count, minGap, maxGap) {
  const group = new THREE.Group();
  const spots = scatter(path, rng, count, minGap, maxGap);
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 9, 6);
  trunkGeo.translate(0, 4.5, 0);
  const trunk = instanced(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }), spots, () => ({ scale: rng.range(0.8, 1.3) }));
  group.add(trunk);
  const leafGeo = new THREE.ConeGeometry(4.2, 2.2, 7, 1, true);
  leafGeo.translate(0, 9.4, 0);
  const leaves = instanced(leafGeo, new THREE.MeshStandardMaterial({ color: 0x2f7a32, roughness: 0.9, side: THREE.DoubleSide }), spots, () => ({ scale: rng.range(0.85, 1.2), rot: rng.range(0, 6.3) }));
  group.add(leaves);
  return group;
}

function mountains(path, rng, color, count, dist, height) {
  const group = new THREE.Group();
  const cx = (path.bounds.minX + path.bounds.maxX) / 2;
  const cz = (path.bounds.minZ + path.bounds.maxZ) / 2;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const r = dist + rng.range(-80, 120);
    const h = height * rng.range(0.6, 1.3);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(h * 1.6, h, 7), mat);
    cone.position.set(cx + Math.cos(a) * r, h / 2 - 2, cz + Math.sin(a) * r);
    cone.rotation.y = rng.range(0, 6);
    group.add(cone);
  }
  return group;
}

function terraceScenery(path, rng) {
  const group = new THREE.Group();
  // Terraced paddies: stacked flat discs of green with water-bright tops.
  const fields = scatter(path, rng, 46, 32, 170);
  const greens = [0x6fa83a, 0x86b844, 0x5c9631, 0x9cc456];
  for (const f of fields) {
    const levels = rng.int(2, 4);
    const r0 = rng.range(12, 22);
    for (let l = 0; l < levels; l++) {
      const r = r0 * (1 - l * 0.22);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r + 0.6, 1.6, 9),
        new THREE.MeshStandardMaterial({ color: rng.pick(greens), roughness: 0.9, flatShading: true }),
      );
      mesh.position.set(f.x, 0.8 + l * 1.6, f.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
    }
  }
  group.add(palms(path, rng, 120, WALL_VERGE + path.halfWidth + 5, 120));
  // Stilt huts with steep roofs.
  const huts = scatter(path, rng, 14, 26, 90);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 1 });
  const thatch = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1, flatShading: true });
  for (const h of huts) {
    const hut = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 3.4), wood);
    body.position.y = 2.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 3.4, 4), thatch);
    roof.position.y = 5.5;
    roof.rotation.y = Math.PI / 4;
    for (const [sx, sz] of [[-1.6, -1.3], [1.6, -1.3], [-1.6, 1.3], [1.6, 1.3]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.5, 0.25), wood);
      leg.position.set(sx, 0.75, sz);
      hut.add(leg);
    }
    hut.add(body, roof);
    hut.position.set(h.x, 0, h.z);
    hut.rotation.y = rng.range(0, 6);
    hut.traverse((o) => { o.castShadow = true; });
    group.add(hut);
  }
  group.add(mountains(path, rng, 0x4a4a78, 14, 620, 160));
  return group;
}

function coastScenery(path, rng) {
  const group = new THREE.Group();
  const b = path.bounds;
  // The sea fills everything south of the circuit's beach.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 1600),
    new THREE.MeshStandardMaterial({ color: 0x1f7bb8, roughness: 0.15, metalness: 0.3 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((b.minX + b.maxX) / 2, 0.02, b.maxZ + 70 + 800);
  group.add(sea);
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(4000, 6), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.7 }));
  surf.rotation.x = -Math.PI / 2;
  surf.position.set((b.minX + b.maxX) / 2, 0.04, b.maxZ + 72);
  group.add(surf);
  group.add(palms(path, rng, 150, WALL_VERGE + path.halfWidth + 4, 110));
  // The volcano to the north, with a plume.
  const volcano = new THREE.Mesh(
    new THREE.CylinderGeometry(40, 330, 300, 11, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x5b4a44, roughness: 1, flatShading: true }),
  );
  volcano.position.set((b.minX + b.maxX) / 2 + 60, 148, b.minZ - 620);
  group.add(volcano);
  const plumeMat = new THREE.MeshStandardMaterial({ color: 0xd9d4cf, roughness: 1, transparent: true, opacity: 0.85, flatShading: true });
  for (let k = 0; k < 7; k++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(45 + k * 12, 0), plumeMat);
    puff.position.set(volcano.position.x + k * 30, 320 + k * 55, volcano.position.z + k * 10);
    group.add(puff);
  }
  group.add(mountains(path, rng, 0x6b8a5a, 10, 700, 120));
  // Beach huts with striped roofs near the shore.
  const huts = scatter(path, rng, 12, 24, 70, (x, z) => z > b.maxZ - 40);
  for (const h of huts) {
    const hut = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 8), new THREE.MeshStandardMaterial({ color: rng.pick([0xe84a3c, 0x2f6fd0, 0xf2c230]) }));
    roof.position.y = 3.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 5), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    pole.position.y = 1.5;
    hut.add(roof, pole);
    hut.position.set(h.x, 0, h.z);
    hut.traverse((o) => { o.castShadow = true; });
    group.add(hut);
  }
  return group;
}

function neonScenery(path, rng) {
  const group = new THREE.Group();
  const towers = scatter(path, rng, 110, path.halfWidth + WALL_VERGE + 9, 150);
  const texCache = [windowsTexture(3, true), windowsTexture(4, true), windowsTexture(5, true)];
  for (const t of towers) {
    const h = rng.range(18, 70) * (t.d > 60 ? 1.5 : 1);
    const w = rng.range(10, 18);
    const tex = texCache[rng.int(0, 2)].clone();
    tex.needsUpdate = true;
    tex.repeat.set(w / 14, h / 26);
    const mat = new THREE.MeshStandardMaterial({ color: 0x23202e, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.7 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * rng.range(0.7, 1.2)), mat);
    tower.position.set(t.x, h / 2, t.z);
    tower.rotation.y = rng.range(0, 6);
    group.add(tower);
  }
  // Neon signs facing the road, close to the walls.
  const signs = scatter(path, rng, 18, path.halfWidth + WALL_VERGE + 3, path.halfWidth + WALL_VERGE + 7);
  for (const s of signs) {
    const [word, color] = rng.pick(NEON_WORDS);
    const tex = neonSignTexture(word, color);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 2.25),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.6, side: THREE.DoubleSide }),
    );
    sign.position.set(s.x, rng.range(4, 7), s.z);
    const near = nearestHeading(path, s.x, s.z);
    sign.rotation.y = -near + Math.PI / 2;
    group.add(sign);
  }
  // Street lamps along the walls: a pole and a glowing head.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 8, 5);
  poleGeo.translate(0, 4, 0);
  const headGeo = new THREE.BoxGeometry(1.4, 0.25, 0.5);
  headGeo.translate(0, 8, 0);
  const lamps = [];
  for (let i = 0; i < path.count; i += 14) {
    for (const side of [-1, 1]) {
      const lat = side * (path.halfWidth + WALL_VERGE + 1.6);
      lamps.push({ x: path.xs[i] + path.nx[i] * lat, z: path.zs[i] + path.nz[i] * lat });
    }
  }
  group.add(instanced(poleGeo, new THREE.MeshStandardMaterial({ color: 0x3a3a46 }), lamps, () => ({})));
  const heads = instanced(headGeo, new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffd890, emissiveIntensity: 2.5 }), lamps, () => ({}));
  heads.castShadow = false;
  group.add(heads);
  return group;
}

function nearestHeading(path, x, z) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < path.count; i += 2) {
    const d = (path.xs[i] - x) ** 2 + (path.zs[i] - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return path.heading[best];
}

export function buildScenery(path, themeId, seed = 5) {
  const rng = createRandom(seed);
  if (themeId === 'terrace') return terraceScenery(path, rng);
  if (themeId === 'coast') return coastScenery(path, rng);
  return neonScenery(path, rng);
}
