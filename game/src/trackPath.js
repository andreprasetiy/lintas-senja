// The track as maths: a closed Catmull-Rom centre line resampled every couple of metres, with its
// tangent, normal and curvature, plus the queries the cars need (nearest point, progress, lateral
// offset) and the corners found from the curvature. No rendering here, so it also runs in Node.

const SPACING = 2;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function denseLoop(points, perSegment) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      out.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  return out;
}

function resample(dense, spacing) {
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const count = Math.round(total / spacing);
  const step = total / count;
  const xs = new Float64Array(count);
  const zs = new Float64Array(count);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * step;
    while (cum[j + 1] < s) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    xs[i] = a[0] + (b[0] - a[0]) * f;
    zs[i] = a[1] + (b[1] - a[1]) * f;
  }
  return { xs, zs, step, total: step * count };
}

/** Builds the sampled track from a track definition (see tracks.js). */
export function buildTrackPath(def) {
  const { xs, zs, step, total } = resample(denseLoop(def.points, 40), SPACING);
  const n = xs.length;
  const tx = new Float64Array(n);
  const tz = new Float64Array(n);
  const nx = new Float64Array(n);
  const nz = new Float64Array(n);
  const curv = new Float64Array(n);
  const heading = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const dx = xs[b] - xs[a];
    const dz = zs[b] - zs[a];
    const len = Math.hypot(dx, dz);
    tx[i] = dx / len;
    tz[i] = dz / len;
    // Right-hand normal when looking along the tangent (x right, z down on the minimap).
    nx[i] = -tz[i];
    nz[i] = tx[i];
    heading[i] = Math.atan2(tz[i], tx[i]);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 3 + n) % n;
    const b = (i + 3) % n;
    let d = heading[b] - heading[a];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curv[i] = d / (6 * step);
  }
  // Smooth the curvature so speed targets do not twitch.
  const smooth = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += curv[(i + k + n) % n];
    smooth[i] = sum / 9;
  }
  const path = {
    def,
    count: n,
    step,
    length: total,
    halfWidth: def.width / 2,
    xs, zs, tx, tz, nx, nz, heading,
    curv: smooth,
  };
  path.corners = findCorners(path);
  path.bounds = boundsOf(path);
  return path;
}

function boundsOf(path) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < path.count; i++) {
    minX = Math.min(minX, path.xs[i]);
    maxX = Math.max(maxX, path.xs[i]);
    minZ = Math.min(minZ, path.zs[i]);
    maxZ = Math.max(maxZ, path.zs[i]);
  }
  return { minX, maxX, minZ, maxZ };
}

/** Index modulo the sample count. */
export function wrapIndex(path, i) {
  const n = path.count;
  return ((i % n) + n) % n;
}

/** Index of the sample at distance s along the lap. */
export function indexAt(path, s) {
  return wrapIndex(path, Math.round(s / path.step));
}

/** World point at distance s along the lap and lateral offset (metres, positive to the right). */
export function pointAt(path, s, lateral = 0) {
  const i = indexAt(path, s);
  return {
    x: path.xs[i] + path.nx[i] * lateral,
    z: path.zs[i] + path.nz[i] * lateral,
    heading: path.heading[i],
    index: i,
  };
}

/**
 * Nearest sample to (x, z), searched around a hint index so a car never jumps to a far part of the
 * track that passes close by. Returns the index, progress s along the lap and lateral offset.
 */
export function locate(path, x, z, hint = -1, window = 40) {
  let best = -1;
  let bestD = Infinity;
  if (hint < 0) {
    for (let i = 0; i < path.count; i++) {
      const d = (path.xs[i] - x) ** 2 + (path.zs[i] - z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  } else {
    for (let k = -window; k <= window; k++) {
      const i = wrapIndex(path, hint + k);
      const d = (path.xs[i] - x) ** 2 + (path.zs[i] - z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const dx = x - path.xs[best];
  const dz = z - path.zs[best];
  const along = dx * path.tx[best] + dz * path.tz[best];
  let s = best * path.step + along;
  if (s < 0) s += path.length;
  if (s >= path.length) s -= path.length;
  return { index: best, s, lateral: dx * path.nx[best] + dz * path.nz[best] };
}

/** The corners: runs of high curvature, each with its apex, direction and a speed it can be taken at. */
function findCorners(path) {
  const n = path.count;
  const threshold = 1 / 90;
  const corners = [];
  let start = -1;
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    const hot = Math.abs(path.curv[i]) > threshold;
    if (hot && start < 0) start = k;
    if ((!hot || k === n) && start >= 0) {
      let apex = start;
      for (let j = start; j < k; j++) if (Math.abs(path.curv[j % n]) > Math.abs(path.curv[apex % n])) apex = j;
      const peak = Math.abs(path.curv[apex % n]);
      if (k - start > 4) {
        corners.push({
          entry: (start % n) * path.step,
          apex: (apex % n) * path.step,
          exit: ((k - 1) % n) * path.step,
          dir: Math.sign(path.curv[apex % n]),
          radius: 1 / peak,
        });
      }
      start = -1;
    }
  }
  return corners;
}

/** Shortest distance from (x, z) to the centre line, by a coarse scan (for placing scenery). */
export function distanceToTrack(path, x, z, stride = 3) {
  let best = Infinity;
  for (let i = 0; i < path.count; i += stride) {
    const d = (path.xs[i] - x) ** 2 + (path.zs[i] - z) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
