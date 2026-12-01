import { FONT_STACK, ensureSize, createCanvas, roundRectPath, fitText } from './draw-utils.js';

const BAR_RATIOS = { none: 0, browser: 0.04, window: 0.034, minimal: 0.026 };
const TEX_PAD = 3; // transparenter Rand in Texeln, damit Bilinear-Filterung am Rand sauber ausläuft

export function barRatio(type) {
  return BAR_RATIOS[type] ?? 0;
}

/**
 * Karten-Layout in Design-Pixeln bei Zoom 1: Das Bild (plus Fensterleiste) wird so
 * eingepasst, dass rundherum der gewünschte Rand (Anteil der Canvas-Kante) bleibt.
 */
export function computeLayout({ imgW, imgH, frameType, canvasW, canvasH, margin }) {
  const ratio = barRatio(frameType);
  const aspect = imgH / imgW + ratio; // cardH / cardW
  const availW = canvasW * (1 - 2 * margin);
  const availH = canvasH * (1 - 2 * margin);
  const cardW = Math.min(availW, availH / aspect);
  return { cardW, cardH: cardW * aspect, barH: cardW * ratio };
}

/**
 * Backt die Karte (Fensterleiste, Bild, abgerundete Ecken, Randlinie) in eine Textur.
 * `texScale` = Texel pro Design-Pixel. `rect` beschreibt die Textur im Karten-Koordinatensystem
 * (Ursprung = Kartenmitte), inklusive des transparenten Rands.
 */
export function bakeCard({ source, layout, radius, border, frame, texScale, target }) {
  const { cardW, cardH, barH } = layout;
  const texW = Math.ceil(cardW * texScale) + TEX_PAD * 2;
  const texH = Math.ceil(cardH * texScale) + TEX_PAD * 2;
  const canvas = target ? ensureSize(target, texW, texH) : createCanvas(texW, texH);
  const ctx = canvas.getContext('2d');
  const sx = (texW - TEX_PAD * 2) / cardW;
  const sy = (texH - TEX_PAD * 2) / cardH;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, texW, texH);
  ctx.setTransform(sx, 0, 0, sy, TEX_PAD, TEX_PAD);

  const dark = frame.theme !== 'light';
  const R = Math.min(radius, cardW / 2, cardH / 2);

  ctx.save();
  roundRectPath(ctx, 0, 0, cardW, cardH, R);
  ctx.clip();
  if (frame.type !== 'none') {
    ctx.fillStyle = dark ? '#0e0f13' : '#ffffff';
    ctx.fillRect(0, 0, cardW, cardH);
    drawChrome(ctx, frame, cardW, barH, dark);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, barH, cardW, cardH - barH);
  ctx.restore();

  if (border) {
    const lw = 1.4;
    ctx.lineWidth = lw;
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)';
    roundRectPath(ctx, lw / 2, lw / 2, cardW - lw, cardH - lw, Math.max(0, R - lw / 2));
    ctx.stroke();
  }

  const padU = TEX_PAD / sx;
  const padV = TEX_PAD / sy;
  return {
    canvas,
    texW,
    texH,
    rect: [-cardW / 2 - padU, -cardH / 2 - padV, cardW / 2 + padU, cardH / 2 + padV],
  };
}

function drawChrome(ctx, frame, cardW, barH, dark) {
  const bar = dark ? '#1b1c22' : '#ececf1';
  const line = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
  const dim = dark ? 'rgba(235,235,245,0.55)' : 'rgba(30,30,40,0.55)';
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, cardW, barH);
  ctx.fillStyle = line;
  ctx.fillRect(0, barH - 1, cardW, 1);

  const cy = barH / 2;
  const dotR = barH * (frame.type === 'minimal' ? 0.12 : 0.15);
  const dotGap = dotR * 3.1;
  const dotX0 = barH * 0.62;
  const colors = frame.type === 'minimal'
    ? [dim, dim, dim]
    : ['#ff5f57', '#febc2e', '#28c840'];
  colors.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(dotX0 + i * dotGap, cy, dotR, 0, Math.PI * 2);
    ctx.fillStyle = frame.type === 'minimal' ? (dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)') : c;
    ctx.fill();
  });

  if (frame.type === 'minimal') return;

  const url = frame.url || '';
  const fontPx = barH * 0.31;
  ctx.font = `500 ${fontPx}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';

  if (frame.type === 'window') {
    ctx.fillStyle = dim;
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, url, cardW * 0.5), cardW / 2, cy + fontPx * 0.04);
    return;
  }

  // Browser: Zurück/Vor-Pfeile, Adressfeld mit Schloss, Menü-Punkte
  const navX = dotX0 + 3 * dotGap + barH * 0.25;
  ctx.strokeStyle = dim;
  ctx.lineWidth = barH * 0.055;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ch = barH * 0.12;
  ctx.beginPath();
  ctx.moveTo(navX + ch * 0.6, cy - ch);
  ctx.lineTo(navX - ch * 0.6, cy);
  ctx.lineTo(navX + ch * 0.6, cy + ch);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(navX + barH * 0.62 - ch * 0.6, cy - ch);
  ctx.lineTo(navX + barH * 0.62 + ch * 0.6, cy);
  ctx.lineTo(navX + barH * 0.62 - ch * 0.6, cy + ch);
  ctx.stroke();

  const pillH = barH * 0.6;
  const pillW = Math.min(cardW * 0.44, cardW - navX * 2.4);
  const pillX = (cardW - pillW) / 2;
  roundRectPath(ctx, pillX, cy - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fillStyle = dark ? '#0f1014' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = line;
  ctx.stroke();

  const lockX = pillX + pillH * 0.55;
  const lw = pillH * 0.26, lh = pillH * 0.2;
  ctx.fillStyle = dim;
  roundRectPath(ctx, lockX - lw / 2, cy - lh * 0.1, lw, lh, lw * 0.18);
  ctx.fill();
  ctx.lineWidth = pillH * 0.055;
  ctx.beginPath();
  ctx.arc(lockX, cy - lh * 0.1, lw * 0.32, Math.PI, 0);
  ctx.stroke();

  ctx.fillStyle = dark ? 'rgba(235,235,245,0.78)' : 'rgba(30,30,40,0.78)';
  ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, url, pillW - pillH * 1.5), pillX + pillH * 0.95, cy + fontPx * 0.04);

  const menuX = cardW - barH * 0.62;
  ctx.fillStyle = dim;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(menuX, cy + i * barH * 0.17, barH * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}
