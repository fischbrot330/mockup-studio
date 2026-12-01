import { mulberry32 } from '../../core/math.js';
import { createCanvas } from '../draw-utils.js';
import { drawMesh } from './mesh.js';
import { drawParticles } from './particles.js';
import { drawWaves } from './waves.js';
import { drawGradient } from './gradient.js';

const DRAWERS = { mesh: drawMesh, particles: drawParticles, waves: drawWaves, gradient: drawGradient };
const BASE_CYCLES_PER_SECOND = 1 / 8;

/**
 * Phase des Hintergrunds in Zyklen. Bei "nahtlos" wird die Zyklenzahl so gerundet,
 * dass sich die Animation exakt nach der Timeline-Dauer wiederholt (perfekte Loops).
 */
export function backgroundPhase(bg, t, duration) {
  if (bg.speed <= 0) return 0;
  if (bg.seamless) {
    const cycles = Math.max(1, Math.round(BASE_CYCLES_PER_SECOND * bg.speed * duration));
    return (cycles * t) / duration;
  }
  return BASE_CYCLES_PER_SECOND * bg.speed * t;
}

function grainTile(cache) {
  if (cache.tile) return cache.tile;
  const size = 192;
  const c = createCanvas(size, size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = mulberry32(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rnd() * 256);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  cache.tile = c;
  return c;
}

function drawGrain(ctx, W, H, k, amount, cache) {
  if (amount <= 0) return;
  const tile = grainTile(cache);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  // Ein Korn = ein Backing-Pixel, unabhängig von der Vorschau-Auflösung
  if (typeof pattern.setTransform === 'function') pattern.setTransform(new DOMMatrix([1 / k, 0, 0, 1 / k, 0, 0]));
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = Math.min(1, amount) * 0.22;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Zeichnet den Hintergrund in Design-Koordinaten (ctx ist bereits mit `k` skaliert). */
export function drawBackground(ctx, W, H, k, bg, t, duration, caches) {
  const draw = DRAWERS[bg.type] ?? drawMesh;
  const type = DRAWERS[bg.type] ? bg.type : 'mesh';
  caches[type] ??= {};
  draw(ctx, W, H, {
    phase: backgroundPhase(bg, t, duration),
    palette: bg.palette,
    params: bg[type] ?? {},
    k,
    cache: caches[type],
  });
  caches.grain ??= {};
  drawGrain(ctx, W, H, k, bg.grain, caches.grain);
}
