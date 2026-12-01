import { TAU, clamp, mixHex, withAlpha } from '../../core/math.js';
import { createNoise } from '../../core/noise.js';

/**
 * Noise-Wellen: mehrere Lagen aus Simplex-Rauschen. Die Zeit läuft auf einem Kreis durch
 * zwei Rausch-Achsen, dadurch wiederholt sich die Animation nach ganzzahligen Zyklen exakt.
 */
export function drawWaves(ctx, W, H, env) {
  const { phase, palette, params, cache } = env;
  cache.noise ??= createNoise(21);
  const { noise3 } = cache.noise;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, palette[0]);
  bg.addColorStop(1, palette[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const layers = clamp(Math.round(params.layers), 2, 9);
  const step = Math.max(4, W / 220);
  const samples = Math.ceil(W / step) + 2;
  const ang = TAU * phase;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const ca2 = Math.cos(ang + 1.7), sa2 = Math.sin(ang + 1.7);
  const ys = (cache.ys = cache.ys?.length === samples ? cache.ys : new Float32Array(samples));
  const lineScale = W / 1920 + 0.2;

  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const baseY = H * (0.34 + 0.5 * t);
    const amp = H * 0.1 * params.amplitude * (0.7 + 0.8 * t);
    const f = (params.frequency * (1.3 + 0.7 * t)) / 1000;
    const R = 0.45 + 0.5 * t;
    const seedZ = i * 11.7;
    let minY = Infinity;
    for (let s = 0; s < samples; s++) {
      const x = s * step;
      const n = 0.8 * noise3(x * f, R * ca, R * sa + seedZ) + 0.35 * noise3(x * f * 2.1 + 19.3, 0.6 * R * ca2, 0.6 * R * sa2 + seedZ + 5.1);
      const y = baseY + amp * n;
      ys[s] = y;
      if (y < minY) minY = y;
    }

    const color = palette[2 + (i % 3)];
    const grad = ctx.createLinearGradient(0, minY, 0, H);
    grad.addColorStop(0, withAlpha(color, 0.3 + 0.35 * t));
    grad.addColorStop(1, withAlpha(color, 0.03));
    ctx.beginPath();
    ctx.moveTo(0, ys[0]);
    for (let s = 1; s < samples; s++) ctx.lineTo(s * step, ys[s]);
    ctx.lineTo((samples - 1) * step, H + 4);
    ctx.lineTo(0, H + 4);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, ys[0]);
    for (let s = 1; s < samples; s++) ctx.lineTo(s * step, ys[s]);
    ctx.lineJoin = 'round';
    const light = mixHex(color, '#ffffff', 0.4);
    ctx.strokeStyle = withAlpha(light, 0.1 + 0.08 * t);
    ctx.lineWidth = (6 + 6 * t) * lineScale;
    ctx.stroke();
    ctx.strokeStyle = withAlpha(light, 0.45 + 0.4 * t);
    ctx.lineWidth = (1 + 1.4 * t) * lineScale;
    ctx.stroke();
  }
}
