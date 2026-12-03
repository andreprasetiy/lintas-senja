// The circuit in 3D: road ribbon, run-off verges, kerbs on the corners, barrier walls, the
// chequered start/finish line under a gantry with five start lights, brake marker boards before
// the big stops and a grandstand on the main straight.

import * as THREE from 'three';
import { WALL_VERGE } from './config.js';
import { wrapIndex } from './trackPath.js';
import {
  asphaltTexture, kerbTexture, checkerTexture, barrierTexture, bannerTexture, brakeBoardTexture, groundTexture,
} from './textures.js';
import { createRandom } from './random.js';

const BARRIERS = {
  terrace: ['#f2efe4', '#2d7a3a'],
  coast: ['#f4f6f8', '#2f6fd0'],
  neon: ['#1a1822', '#ff3fa4'],
};

/**
 * A strip along the track between two lateral offsets, at height y. `keep(i)` picks the samples
 * it covers (default all); vRepeat is metres per texture repeat along the track.
 */
function ribbon(path, latA, latB, y, vRepeat, keep = () => true, yB = y) {
  const pos = [];
  const uv = [];
  const idx = [];
  const n = path.count;
  let vert = 0;
  let prevKept = false;
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    const on = keep(i);
    if (!on) { prevKept = false; continue; }
    const v = (k * path.step) / vRepeat;
    pos.push(path.xs[i] + path.nx[i] * latA, y, path.zs[i] + path.nz[i] * latA);
    pos.push(path.xs[i] + path.nx[i] * latB, yB, path.zs[i] + path.nz[i] * latB);
    uv.push(0, v, 1, v);
    if (prevKept) {
      const a = vert - 2;
      idx.push(a, vert, a + 1, a + 1, vert, vert + 1);
    }
    vert += 2;
    prevKept = true;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function orientFix(geo) {
  // Make every face point up: ribbons are wound by the normal direction.
  const p = geo.attributes.position;
  if (p.count >= 3) {
    const nrm = geo.attributes.normal;
    if (nrm && nrm.getY(0) < 0) {
      const index = geo.index.array;
      for (let t = 0; t < index.length; t += 3) {
        const tmp = index[t + 1];
        index[t + 1] = index[t + 2];
        index[t + 2] = tmp;
      }
      geo.computeVertexNormals();
    }
  }
  return geo;
}

export function buildTrackMesh(path, theme, themeId) {
  const group = new THREE.Group();
  const hw = path.halfWidth;
  const night = theme.night;

  // Ground: a big plane under everything.
  const groundTex = groundTexture(theme.ground, 11);
  groundTex.repeat.set(120, 120);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: groundTex, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((path.bounds.minX + path.bounds.maxX) / 2, -0.05, (path.bounds.minZ + path.bounds.maxZ) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  // Run-off verges both sides.
  const vergeTex = groundTexture(theme.verge, 12);
  vergeTex.repeat.set(1, 1);
  const vergeMat = new THREE.MeshStandardMaterial({ map: vergeTex, roughness: 1 });
  for (const side of [-1, 1]) {
    const geo = orientFix(ribbon(path, side * hw, side * (hw + WALL_VERGE + 0.5), 0.0, 8));
    const m = new THREE.Mesh(geo, vergeMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // Road.
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTexture(night),
    roughness: night ? 0.45 : 0.85,
    metalness: night ? 0.25 : 0,
  });
  const road = new THREE.Mesh(orientFix(ribbon(path, -hw, hw, 0.02, 16)), roadMat);
  road.receiveShadow = true;
  group.add(road);

  // Kerbs where the road bends hard, inside and outside.
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.7 });
  const bendy = (i) => {
    for (let k = -6; k <= 6; k += 3) if (Math.abs(path.curv[wrapIndex(path, i + k)]) > 1 / 110) return true;
    return false;
  };
  for (const side of [-1, 1]) {
    const geo = orientFix(ribbon(path, side * (hw - 0.2), side * (hw + 1.3), 0.06, 2, bendy, 0.03));
    const m = new THREE.Mesh(geo, kerbMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // Barrier walls at the edge of the run-off.
  const [ca, cb] = BARRIERS[themeId];
  const wallTex = barrierTexture(ca, cb);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.6,
    side: THREE.DoubleSide,
    emissive: night ? 0xffffff : 0x000000,
    emissiveMap: night ? wallTex : null,
    emissiveIntensity: night ? 0.35 : 0,
  });
  for (const side of [-1, 1]) {
    const lat = side * (hw + WALL_VERGE + 0.6);
    const pos = [];
    const uv = [];
    const idx = [];
    for (let k = 0; k <= path.count; k++) {
      const i = k % path.count;
      const x = path.xs[i] + path.nx[i] * lat;
      const z = path.zs[i] + path.nz[i] * lat;
      const v = (k * path.step) / 6;
      pos.push(x, 0, z, x, 1.15, z);
      uv.push(v, 0, v, 1);
      if (k > 0) {
        const a = (k - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const wall = new THREE.Mesh(geo, wallMat);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  const startLine = buildStartLine(path, hw);
  group.add(startLine.group);
  group.add(buildBrakeBoards(path, hw));
  group.add(buildGrandstand(path, hw, night));

  return { group, lights: startLine.lights };
}

/** The chequered line across the road at s = 0, the gantry over it and its five start lights. */
function buildStartLine(path, hw) {
  const group = new THREE.Group();
  const i = 0;
  const x = path.xs[i];
  const z = path.zs[i];
  const h = path.heading[i];

  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(4, hw * 2),
    new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.8 }),
  );
  line.material.map.rotation = Math.PI / 2;
  line.material.map.center.set(0.5, 0.5);
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = -h;
  line.position.set(x, 0.05, z);
  line.receiveShadow = true;
  group.add(line);

  const gantry = new THREE.Group();
  gantry.position.set(x, 0, z);
  gantry.rotation.y = -h;
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, metalness: 0.6, roughness: 0.4 });
  const span = hw + 3;
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), postMat);
    post.position.set(0, 4.5, side * span);
    post.castShadow = true;
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, span * 2 + 0.8), postMat);
  beam.position.set(0, 8.4, 0);
  beam.castShadow = true;
  gantry.add(beam);
  // Banner on both faces of the beam.
  const bannerTex = bannerTexture('LINTAS SENJA • FINISH', { w: 1024, h: 128 });
  for (const face of [-1, 1]) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(span * 2, 1.9),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: 0.55 }),
    );
    banner.position.set(face * 0.61, 8.4, 0);
    banner.rotation.y = face * Math.PI / 2;
    gantry.add(banner);
  }
  // Five start lights facing the grid (the grid is behind the line, at -x in gantry space).
  const lights = [];
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 6.2), new THREE.MeshStandardMaterial({ color: 0x0b0b0d }));
  housing.position.set(-0.9, 6.7, 0);
  gantry.add(housing);
  for (let k = 0; k < 5; k++) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x220606, emissive: 0x000000, emissiveIntensity: 3 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), mat);
    bulb.position.set(-1.25, 6.7, (k - 2) * 1.2);
    gantry.add(bulb);
    lights.push(mat);
  }
  group.add(gantry);
  return { group, lights };
}

/** Sets the gantry lights: `reds` lit red, or all green, or all dark. */
export function setStartLights(lights, reds, green) {
  lights.forEach((mat, k) => {
    if (green) {
      mat.color.setHex(0x0f5f18);
      mat.emissive.setHex(0x2bff4a);
    } else if (k < reds) {
      mat.color.setHex(0x5f0f0f);
      mat.emissive.setHex(0xff1a1a);
    } else {
      mat.color.setHex(0x220606);
      mat.emissive.setHex(0x000000);
    }
  });
}

/** 150 / 100 / 50 boards on the outside before every corner that needs a real stop. */
function buildBrakeBoards(path, hw) {
  const group = new THREE.Group();
  const textures = { 150: brakeBoardTexture(150), 100: brakeBoardTexture(100), 50: brakeBoardTexture(50) };
  const postMat = new THREE.MeshStandardMaterial({ color: 0x8a8d96 });
  for (const corner of path.corners) {
    if (corner.radius > 75) continue;
    for (const metres of [150, 100, 50]) {
      const s = corner.entry - metres;
      const i = wrapIndex(path, Math.round(s / path.step));
      const lat = -corner.dir * (hw + 3.2);
      const board = new THREE.Group();
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2), new THREE.MeshStandardMaterial({ map: textures[metres], side: THREE.DoubleSide }));
      face.position.y = 2.4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.15), postMat);
      post.position.y = 0.8;
      board.add(face, post);
      board.position.set(path.xs[i] + path.nx[i] * lat, 0, path.zs[i] + path.nz[i] * lat);
      // Face the oncoming cars.
      board.rotation.y = -path.heading[i] - Math.PI / 2;
      group.add(board);
    }
  }
  return group;
}

/** Stepped grandstand with a crowd of coloured blocks, outside the wall on the main straight. */
function buildGrandstand(path, hw, night) {
  const group = new THREE.Group();
  const rng = createRandom(21);
  const i0 = wrapIndex(path, Math.round(-70 / path.step));
  const bays = Math.floor(58 / path.step / 3);
  const standMat = new THREE.MeshStandardMaterial({ color: night ? 0x2b2638 : 0xc9c2b4, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: night ? 0x3a1f55 : 0xb8402f, roughness: 0.6 });
  const crowdGeo = new THREE.BoxGeometry(0.55, 0.9, 0.55);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const people = [];
  const colours = [0xe94e3c, 0xf5c242, 0x3b7dd8, 0xffffff, 0x2bb673, 0xe86fb0, 0x222222];
  for (let bay = 0; bay < bays; bay++) {
    const i = wrapIndex(path, i0 + bay * 3);
    for (let row = 0; row < 5; row++) {
      const lat = -(hw + 11 + row * 1.6);
      const x = path.xs[i] + path.nx[i] * lat;
      const z = path.zs[i] + path.nz[i] * lat;
      const step = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.8 + row * 0.9, 1.7), standMat);
      step.position.set(x, (0.8 + row * 0.9) / 2, z);
      step.rotation.y = -path.heading[i];
      step.receiveShadow = true;
      group.add(step);
      for (let p = 0; p < 4; p++) {
        if (rng.next() < 0.18) continue;
        people.push({ x: x + path.tx[i] * (p * 1.5 - 2.2), y: 0.8 + row * 0.9 + 0.45, z: z + path.tz[i] * (p * 1.5 - 2.2), c: rng.pick(colours) });
      }
    }
    const roofLat = -(hw + 14.5);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 10), roofMat);
    roof.position.set(path.xs[i] + path.nx[i] * roofLat, 7.2, path.zs[i] + path.nz[i] * roofLat);
    roof.rotation.y = -path.heading[i];
    roof.castShadow = true;
    group.add(roof);
    // A post at the back of each bay holds the roof up.
    const postLat = -(hw + 19);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.2, 0.4), standMat);
    post.position.set(path.xs[i] + path.nx[i] * postLat, 3.6, path.zs[i] + path.nz[i] * postLat);
    group.add(post);
  }
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, people.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  people.forEach((p, k) => {
    m.makeTranslation(p.x, p.y, p.z);
    crowd.setMatrixAt(k, m);
    crowd.setColorAt(k, col.setHex(p.c));
  });
  group.add(crowd);
  return group;
}
