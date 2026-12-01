import { DEG, mixHex, withAlpha } from '../../core/math.js';

/** Statischer, mehrstufiger Farbverlauf mit weichem Lichtfleck. */
export function drawGradient(ctx, W, H, env) {
  const { palette, params } = env;
  const a = params.angle * DEG;
  const half = (Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a))) / 2;
  const cx = W / 2, cy = H / 2;
  const g = ctx.createLinearGradient(cx - Math.cos(a) * half, cy - Math.sin(a) * half, cx + Math.cos(a) * half, cy + Math.sin(a) * half);
  g.addColorStop(0, palette[0]);
  g.addColorStop(0.5, palette[1]);
  g.addColorStop(1, mixHex(palette[1], palette[2], 0.7));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const r = Math.max(W, H) * 0.6;
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.2, 0, W * 0.78, H * 0.2, r);
  glow.addColorStop(0, withAlpha(palette[3], 0.35));
  glow.addColorStop(1, withAlpha(palette[3], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}
