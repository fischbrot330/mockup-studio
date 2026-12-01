import { FONT_STACK, roundRectPath } from './draw-utils.js';

/**
 * Zeichnet das Wasserzeichen in Design-Koordinaten (ctx ist mit dem Vorschau-/Export-Faktor skaliert).
 * `ink` wird passend zum Hintergrund gewählt, ein weicher Schatten sichert die Lesbarkeit.
 */
export function drawWatermark(ctx, W, H, wm, ink = '#ffffff') {
  const text = (wm.text ?? '').trim();
  if (!wm.enabled || (!text && !wm.logo)) return;

  const size = wm.size;
  const pad = Math.round(Math.min(W, H) * 0.04);
  const logo = wm.logo ? size * 1.2 : 0;
  const gap = text && logo ? size * 0.45 : 0;

  ctx.save();
  ctx.font = `650 ${size}px ${FONT_STACK}`;
  const textW = text ? ctx.measureText(text).width : 0;
  const total = logo + gap + textW;
  const h = Math.max(size * 1.2, logo);

  const pos = wm.position ?? 'br';
  const x0 = pos.endsWith('l') ? pad : pos.endsWith('r') ? W - pad - total : (W - total) / 2;
  const cy = pos.startsWith('t') ? pad + h / 2 : H - pad - h / 2;

  ctx.globalAlpha = wm.opacity;
  ctx.shadowColor = ink === '#ffffff' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)';
  ctx.shadowBlur = size * 0.35;
  ctx.shadowOffsetY = size * 0.06;

  let x = x0;
  if (logo) {
    const r = logo * 0.3;
    roundRectPath(ctx, x, cy - logo / 2, logo, logo, r);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = ink === '#ffffff' ? '#101014' : '#ffffff';
    ctx.beginPath();
    const c = logo * 0.5;
    ctx.moveTo(x + c, cy - logo * 0.26);
    ctx.lineTo(x + c + logo * 0.26, cy);
    ctx.lineTo(x + c, cy + logo * 0.26);
    ctx.lineTo(x + c - logo * 0.26, cy);
    ctx.closePath();
    ctx.fill();
    x += logo + gap;
  }
  if (text) {
    ctx.shadowColor = ink === '#ffffff' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, cy + size * 0.04);
  }
  ctx.restore();
}
