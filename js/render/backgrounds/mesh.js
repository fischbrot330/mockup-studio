import { TAU, clamp, mulberry32, withAlpha } from '../../core/math.js';
import { createCanvas, ensureSize } from '../draw-utils.js';

function buildBlobs(n) {
  const rnd = mulberry32(11);
  return Array.from({ length: n }, (_, i) => ({
    ax: 0.08 + rnd() * 0.84,
    ay: 0.08 + rnd() * 0.84,
    ox: 0.1 + rnd() * 0.18,
    oy: 0.1 + rnd() * 0.18,
    hx: 1 + Math.floor(rnd() * 2),
    hy: 1 + Math.floor(rnd() * 2),
    px: rnd(),
    py: rnd(),
    pr: rnd(),
    r: 0.38 + rnd() * 0.32,
    color: i % 4 === 3 ? 1 : 2 + (i % 3),
    alpha: 0.55 + rnd() * 0.35,
  }));
}

/**
 * Mesh-Gradient: weiche Farbflächen auf Lissajous-Bahnen mit ganzzahligen Harmonischen
 * (dadurch nahtlos loopbar). Gezeichnet in niedriger Auflösung und hochskaliert –
 * bei so weichen Verläufen ist das unsichtbar und mehrfach schneller.
 */
export function drawMesh(ctx, W, H, env) {
  const { phase, palette, params, cache, k } = env;
  const n = clamp(Math.round(params.blobs), 2, 10);
  if (cache.n !== n) {
    cache.blobs = buildBlobs(n);
    cache.n = n;
  }
  const lw = Math.max(48, Math.round(W * k * 0.3));
  const lh = Math.max(48, Math.round(H * k * 0.3));
  cache.lo = ensureSize(cache.lo ?? createCanvas(lw, lh), lw, lh);
  const l = cache.lo.getContext('2d');
  l.setTransform(lw / W, 0, 0, lh / H, 0, 0);

  const base = l.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, palette[0]);
  base.addColorStop(1, palette[1]);
  l.fillStyle = base;
  l.fillRect(0, 0, W, H);

  const size = Math.max(W, H) * params.scale;
  for (const b of cache.blobs) {
    const x = (b.ax + b.ox * Math.sin(TAU * (b.hx * phase + b.px))) * W;
    const y = (b.ay + b.oy * Math.cos(TAU * (b.hy * phase + b.py))) * H;
    const r = b.r * size * (1 + 0.1 * Math.sin(TAU * (phase + b.pr)));
    const col = palette[b.color];
    const g = l.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, withAlpha(col, b.alpha));
    g.addColorStop(0.55, withAlpha(col, b.alpha * 0.35));
    g.addColorStop(1, withAlpha(col, 0));
    l.fillStyle = g;
    l.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cache.lo, 0, 0, W, H);
}
