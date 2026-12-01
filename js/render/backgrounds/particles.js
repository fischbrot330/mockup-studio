import { TAU, clamp, mulberry32, withAlpha } from '../../core/math.js';
import { createCanvas } from '../draw-utils.js';

const BUCKETS = 6;

function buildPoints(count, W, H) {
  const rnd = mulberry32(5);
  const cols = Math.max(2, Math.round(Math.sqrt((count * W) / H)));
  const rows = Math.max(2, Math.ceil(count / cols));
  const cw = W / cols;
  const ch = H / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.slice(0, count).map(([c, r]) => ({
    ax: (c + 0.15 + rnd() * 0.7) * cw,
    ay: (r + 0.15 + rnd() * 0.7) * ch,
    ox: cw * (0.35 + rnd() * 0.65),
    oy: ch * (0.35 + rnd() * 0.65),
    hx: 1 + Math.floor(rnd() * 3),
    hy: 1 + Math.floor(rnd() * 3),
    px: rnd(),
    py: rnd(),
    size: 0.6 + rnd() * 0.9,
    color: 2 + Math.floor(rnd() * 3),
  }));
}

function glowSprite(color) {
  const c = createCanvas(64, 64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, withAlpha(color, 0.95));
  grad.addColorStop(0.18, withAlpha(color, 0.5));
  grad.addColorStop(0.5, withAlpha(color, 0.12));
  grad.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** Partikel-Netzwerk: Punkte kreisen um Ankerpunkte, nahe Punkte werden durch Linien verbunden. */
export function drawParticles(ctx, W, H, env) {
  const { phase, palette, params, cache } = env;
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.hypot(W, H) * 0.62);
  bg.addColorStop(0, palette[1]);
  bg.addColorStop(1, palette[0]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const count = clamp(Math.round(params.count), 10, 260);
  const key = `${count}|${W}|${H}`;
  if (cache.key !== key) {
    cache.pts = buildPoints(count, W, H);
    cache.xs = new Float32Array(cache.pts.length);
    cache.ys = new Float32Array(cache.pts.length);
    cache.segs = Array.from({ length: BUCKETS }, () => []);
    cache.key = key;
  }
  const palKey = palette.join('');
  if (cache.palKey !== palKey) {
    cache.sprites = [2, 3, 4].map((i) => glowSprite(palette[i]));
    cache.palKey = palKey;
  }

  const { pts, xs, ys, segs } = cache;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    xs[i] = p.ax + p.ox * Math.sin(TAU * (p.hx * phase + p.px));
    ys[i] = p.ay + p.oy * Math.cos(TAU * (p.hy * phase + p.py));
  }

  const D = params.distance;
  const D2 = D * D;
  for (const s of segs) s.length = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = xs[i] - xs[j];
      const dy = ys[i] - ys[j];
      const d2 = dx * dx + dy * dy;
      if (d2 >= D2) continue;
      const a = 1 - Math.sqrt(d2) / D;
      segs[Math.min(BUCKETS - 1, Math.floor(a * BUCKETS))].push(xs[i], ys[i], xs[j], ys[j]);
    }
  }

  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, W / 1500);
  for (let b = 0; b < BUCKETS; b++) {
    const s = segs[b];
    if (!s.length) continue;
    ctx.strokeStyle = withAlpha(palette[3], ((b + 1) / BUCKETS) * 0.55);
    ctx.beginPath();
    for (let i = 0; i < s.length; i += 4) {
      ctx.moveTo(s[i], s[i + 1]);
      ctx.lineTo(s[i + 2], s[i + 3]);
    }
    ctx.stroke();
  }

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const r = 7 * p.size * params.size * (W / 1920 + 0.4);
    ctx.drawImage(cache.sprites[p.color - 2], xs[i] - r, ys[i] - r, r * 2, r * 2);
  }
}
