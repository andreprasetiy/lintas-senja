// The 3D stage for one circuit: renderer, sky dome, sun and fill light with shadows, fog, and the
// track and scenery meshes. Switching circuits rebuilds the scene.

import * as THREE from 'three';
import { THEMES } from './tracks.js';
import { buildTrackMesh } from './trackMesh.js';
import { buildScenery } from './scenery.js';

export function createRenderer(canvas, preserve = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

function skyDome(theme) {
  const geo = new THREE.SphereGeometry(2200, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(theme.skyTop) },
      mid: { value: new THREE.Color(theme.skyMid) },
      low: { value: new THREE.Color(theme.skyLow) },
      sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() },
      sunCol: { value: new THREE.Color(theme.sun) },
      night: { value: theme.night ? 1 : 0 },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){
        float h = clamp(vDir.y, -0.1, 1.0);
        vec3 col = mix(low, mid, smoothstep(-0.02, 0.18, h));
        col = mix(col, top, smoothstep(0.18, 0.75, h));
        float d = max(dot(vDir, sunDir), 0.0);
        col += sunCol * (pow(d, 600.0) * (1.0 - night) * 4.0 + pow(d, 12.0) * 0.35);
        if (night > 0.5) {
          vec3 cell = floor(vDir * 380.0);
          float s = step(0.996, hash(cell)) * smoothstep(0.08, 0.4, h);
          col += vec3(s);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

/** Builds the whole scene for a circuit; returns what the game moves or updates each frame. */
export function buildStage(path) {
  const def = path.def;
  const theme = THEMES[def.theme];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.fog);
  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);
  const sky = skyDome(theme);
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sun, theme.sunIntensity);
  const dir = new THREE.Vector3(...theme.sunDir).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  scene.add(sun.target);

  const track = buildTrackMesh(path, theme, def.theme);
  scene.add(track.group);
  scene.add(buildScenery(path, def.theme));

  return {
    scene,
    theme,
    sky,
    sun,
    sunDir: dir,
    lights: track.lights,
    /** Keeps the shadow box and the sky centred on the point of interest. */
    follow(x, z) {
      sun.position.set(x + dir.x * 200, dir.y * 200, z + dir.z * 200);
      sun.target.position.set(x, 0, z);
      sky.position.set(x, 0, z);
    },
  };
}
