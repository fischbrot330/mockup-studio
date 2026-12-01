import { clamp, withAlpha } from '../core/math.js';
import { createCanvas, ensureSize, roundRectPath } from './draw-utils.js';

/**
 * Mehrstufiger Schatten: vier Schichten mit wachsender Höhe, Unschärfe und
 * negativer Ausbreitung (wie gestapelte CSS-Schatten). Jede Schicht wird einmal
 * als unscharfes Sprite gebacken und pro Frame nur noch affin gezeichnet.
 */
const LAYERS = [
  { f: 0.1, blur: 0.12, alpha: 0.5, spread: 0 },
  { f: 0.3, blur: 0.3, alpha: 0.34, spread: -0.04 },
  { f: 0.6, blur: 0.65, alpha: 0.27, spread: -0.1 },
  { f: 1, blur: 1.2, alpha: 0.22, spread: -0.18 },
];

export function shadowKey(layout, radius, p) {
  return [layout.cardW.toFixed(1), layout.cardH.toFixed(1), radius, p.elevation, p.softness, p.opacity, p.color].join('|');
}

export function bakeShadow(layout, radius, p, previous) {
  const { cardW, cardH } = layout;
  const layers = LAYERS.map((def, i) => {
    const e = p.elevation * def.f;
    const sigma = Math.max(0.8, p.softness * (1.5 + p.elevation * def.blur * 0.45));
    const spread = p.elevation * def.spread;
    const margin = Math.ceil(sigma * 3 + Math.abs(spread) + 2);
    const ss = clamp(3 / sigma, 0.15, 1); // Texel pro Einheit: weiche Schichten brauchen kaum Auflösung
    const texW = Math.ceil((cardW + margin * 2) * ss);
    const texH = Math.ceil((cardH + margin * 2) * ss);
    const canvas = previous?.layers[i]?.canvas ?? createCanvas(1, 1);
    ensureSize(canvas, texW, texH);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, texW, texH);

    // Zeichnet die Form außerhalb des Canvas, nur ihr Schatten landet im Sprite.
    const off = texW + 64;
    ctx.shadowColor = withAlpha(p.color, clamp(p.opacity * def.alpha, 0, 1));
    ctx.shadowBlur = 2 * sigma * ss;
    ctx.shadowOffsetX = off;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#000';
    const sx = texW / (cardW + margin * 2);
    const sy = texH / (cardH + margin * 2);
    ctx.setTransform(sx, 0, 0, sy, -off, 0);
    roundRectPath(ctx, margin - spread, margin - spread, cardW + spread * 2, cardH + spread * 2, Math.max(0, radius + spread));
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    return {
      canvas,
      elevation: e,
      rect: [-cardW / 2 - margin, -cardH / 2 - margin, cardW / 2 + margin, cardH / 2 + margin],
    };
  });
  return { layers };
}

export function drawShadow(ctx, camera, shadow, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  const light = [Math.cos(a) * 0.5, Math.sin(a) * 0.5];
  for (const layer of shadow.layers) {
    const m = camera.shadowMatrix(layer.elevation, light);
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    const [u0, v0, u1, v1] = layer.rect;
    ctx.drawImage(layer.canvas, u0, v0, u1 - u0, v1 - v0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
