import { clamp } from '../core/math.js';

const SEAM_PAD = 0.75; // Dreiecke werden minimal vergrößert, damit zwischen ihnen keine Nähte aufblitzen

/**
 * Zeichnet eine Textur perspektivisch korrekt. Canvas 2D kennt nur affine Transformationen,
 * deshalb wird die Textur in ein Gitter aus Dreiecken zerlegt; jedes Dreieck wird affin
 * abgebildet. Die Gitterdichte richtet sich nach der Stärke der Perspektive.
 *
 * Ohne Kippung ist die Abbildung exakt affin und es genügt ein einziger drawImage-Aufruf.
 * Gezeichnet wird in Backing-Store-Pixeln (Transformation = Identität).
 *
 * @returns Anzahl der gezeichneten Dreiecke (für Diagnose und Tests)
 */
export function drawProjectedTexture(ctx, tex, camera, viewW, viewH) {
  const { canvas, rect, texW, texH } = tex;
  const [u0, v0, u1, v1] = rect;
  const corners = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]];
  const w = corners.map(([u, v]) => camera.weight(u, v));
  const p = corners.map(([u, v]) => camera.project(u, v));

  const ratioX = Math.max(w[1] / w[0], w[0] / w[1], w[3] / w[2], w[2] / w[3]);
  const ratioY = Math.max(w[2] / w[0], w[0] / w[2], w[3] / w[1], w[1] / w[3]);
  const lenX = Math.max(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), Math.hypot(p[3][0] - p[2][0], p[3][1] - p[2][1]));
  const lenY = Math.max(Math.hypot(p[2][0] - p[0][0], p[2][1] - p[0][1]), Math.hypot(p[3][0] - p[1][0], p[3][1] - p[1][1]));

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (ratioX < 1.0008 && ratioY < 1.0008) {
    ctx.setTransform(
      (p[1][0] - p[0][0]) / texW, (p[1][1] - p[0][1]) / texW,
      (p[2][0] - p[0][0]) / texH, (p[2][1] - p[0][1]) / texH,
      p[0][0], p[0][1],
    );
    ctx.drawImage(canvas, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return 0;
  }

  // Fehler affiner Interpolation ~ Länge·(Verhältnis−1)/(8·N²) -> N für ≈0,35 px Abweichung
  const subdiv = (len, ratio) => (ratio < 1.0008 ? 1 : clamp(Math.ceil(Math.sqrt((len * (ratio - 1)) / 2.8)), 2, 32));
  const N = subdiv(lenX, ratioX);
  const M = subdiv(lenY, ratioY);

  const gx = new Float64Array((N + 1) * (M + 1));
  const gy = new Float64Array((N + 1) * (M + 1));
  for (let j = 0; j <= M; j++) {
    for (let i = 0; i <= N; i++) {
      const [x, y] = camera.project(u0 + ((u1 - u0) * i) / N, v0 + ((v1 - v0) * j) / M);
      gx[j * (N + 1) + i] = x;
      gy[j * (N + 1) + i] = y;
    }
  }

  const dx = texW / N;
  const dy = texH / M;
  let drawn = 0;
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
      const minX = Math.min(gx[a], gx[b], gx[c], gx[d]);
      const maxX = Math.max(gx[a], gx[b], gx[c], gx[d]);
      const minY = Math.min(gy[a], gy[b], gy[c], gy[d]);
      const maxY = Math.max(gy[a], gy[b], gy[c], gy[d]);
      if (maxX < -4 || minX > viewW + 4 || maxY < -4 || minY > viewH + 4) continue;
      const tx0 = i * dx, ty0 = j * dy, tx1 = tx0 + dx, ty1 = ty0 + dy;
      drawTriangle(ctx, canvas, texW, texH, gx[a], gy[a], gx[b], gy[b], gx[c], gy[c], tx0, ty0, tx1, ty0, tx0, ty1);
      drawTriangle(ctx, canvas, texW, texH, gx[b], gy[b], gx[d], gy[d], gx[c], gy[c], tx1, ty0, tx1, ty1, tx0, ty1);
      drawn += 2;
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return drawn;
}

function drawTriangle(ctx, img, texW, texH, X0, Y0, X1, Y1, X2, Y2, x0, y0, x1, y1, x2, y2) {
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(det) < 1e-9) return;
  const a = ((X1 - X0) * (y2 - y0) - (X2 - X0) * (y1 - y0)) / det;
  const c = ((X2 - X0) * (x1 - x0) - (X1 - X0) * (x2 - x0)) / det;
  const b = ((Y1 - Y0) * (y2 - y0) - (Y2 - Y0) * (y1 - y0)) / det;
  const d = ((Y2 - Y0) * (x1 - x0) - (Y1 - Y0) * (x2 - x0)) / det;
  const e = X0 - a * x0 - c * y0;
  const f = Y0 - b * x0 - d * y0;
  const texelOnScreen = Math.sqrt(Math.abs(a * d - b * c));
  if (texelOnScreen < 1e-6) return;

  // Dreieck vom Schwerpunkt aus leicht aufblasen
  const gx = (X0 + X1 + X2) / 3, gy = (Y0 + Y1 + Y2) / 3;
  const grow = (X, Y) => {
    const vx = X - gx, vy = Y - gy;
    const len = Math.hypot(vx, vy) || 1;
    return [X + (vx / len) * SEAM_PAD, Y + (vy / len) * SEAM_PAD];
  };
  const [A0, B0] = grow(X0, Y0);
  const [A1, B1] = grow(X1, Y1);
  const [A2, B2] = grow(X2, Y2);

  const padT = Math.ceil(SEAM_PAD / texelOnScreen) + 2;
  const sx = clamp(Math.floor(Math.min(x0, x1, x2) - padT), 0, texW);
  const sy = clamp(Math.floor(Math.min(y0, y1, y2) - padT), 0, texH);
  const ex = clamp(Math.ceil(Math.max(x0, x1, x2) + padT), 0, texW);
  const ey = clamp(Math.ceil(Math.max(y0, y1, y2) + padT), 0, texH);
  if (ex <= sx || ey <= sy) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(A0, B0);
  ctx.lineTo(A1, B1);
  ctx.lineTo(A2, B2);
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(a, b, c, d, e, f);
  ctx.drawImage(img, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  ctx.restore();
}
