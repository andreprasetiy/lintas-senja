// The minimap: the whole circuit outline in the corner, with the chequered start line, every car as
// a dot in its livery and the player as a bright arrow. Also draws the small track outlines on the
// circuit select cards.

const TAU = Math.PI * 2;

function fitTransform(path, size, pad) {
  const b = path.bounds;
  const w = b.maxX - b.minX;
  const h = b.maxZ - b.minZ;
  const scale = (size - pad * 2) / Math.max(w, h);
  const ox = pad + (size - pad * 2 - w * scale) / 2;
  const oy = pad + (size - pad * 2 - h * scale) / 2;
  return (x, z) => [ox + (x - b.minX) * scale, oy + (z - b.minZ) * scale];
}

/** Draws the track outline on a 2D context; `style` sets the colours and line widths. */
export function drawTrackOutline(ctx, path, size, { pad = 14, edge = '#0b0d14', road = '#f4efe2', edgeWidth = 9, roadWidth = 5 } = {}) {
  const map = fitTransform(path, size, pad);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const trace = () => {
    ctx.beginPath();
    for (let i = 0; i <= path.count; i += 2) {
      const k = i % path.count;
      const [x, y] = map(path.xs[k], path.zs[k]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.strokeStyle = edge;
  ctx.lineWidth = edgeWidth;
  trace();
  ctx.stroke();
  ctx.strokeStyle = road;
  ctx.lineWidth = roadWidth;
  trace();
  ctx.stroke();
  // Start/finish: a chequered tick across the line.
  const [sx, sy] = map(path.xs[0], path.zs[0]);
  const ang = path.heading[0];
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ang);
  for (let k = -2; k < 2; k++) {
    ctx.fillStyle = k % 2 ? '#111' : '#fff';
    ctx.fillRect(-2, k * 3, 4, 3);
  }
  ctx.restore();
  return map;
}

function hex(c) {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  let base = null;
  let map = null;
  let pathRef = null;
  return {
    /** Pre-renders the outline for a circuit. */
    setTrack(path) {
      pathRef = path;
      base = document.createElement('canvas');
      base.width = canvas.width;
      base.height = canvas.height;
      const b = base.getContext('2d');
      map = drawTrackOutline(b, path, canvas.width, { pad: 16, edgeWidth: 11, roadWidth: 6 });
    },
    draw(cars, player) {
      if (!base) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(base, 0, 0);
      for (const car of cars) {
        if (car === player) continue;
        const [x, y] = map(car.x, car.z);
        ctx.fillStyle = hex(car.livery.body);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      const [px, py] = map(player.x, player.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(player.heading);
      ctx.fillStyle = '#ffd23a';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return pathRef;
    },
  };
}
