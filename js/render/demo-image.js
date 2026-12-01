import { mulberry32, withAlpha } from '../core/math.js';
import { FONT_STACK, createCanvas, roundRectPath } from './draw-utils.js';

export const DEMO_SIZE = { w: 1600, h: 1000 };

const INK = '#14151f';
const MUTED = '#7b8094';
const LINE = '#e8eaf2';
const PAGE = '#f4f5fa';
const WHITE = '#ffffff';
const ACCENT = '#5b6cff';
const VIOLET = '#9b5cf6';
const GREEN = '#17b26a';
const RED = '#f04438';
const AMBER = '#f5a623';
const CYAN = '#22b8cf';

function panel(g, x, y, w, h, r = 18) {
  g.save();
  g.shadowColor = 'rgba(30,36,80,0.08)';
  g.shadowBlur = 24;
  g.shadowOffsetY = 8;
  roundRectPath(g, x, y, w, h, r);
  g.fillStyle = WHITE;
  g.fill();
  g.restore();
  roundRectPath(g, x + 0.5, y + 0.5, w - 1, h - 1, r);
  g.strokeStyle = LINE;
  g.lineWidth = 1;
  g.stroke();
}

function label(g, str, x, y, { size = 16, weight = 500, color = INK, align = 'left' } = {}) {
  g.font = `${weight} ${size}px ${FONT_STACK}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(str, x, y);
}

function smoothPath(g, pts) {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  g.lineTo(last[0], last[1]);
}

function series(rnd, n, base, trend, noise) {
  const out = [];
  let v = base;
  for (let i = 0; i < n; i++) {
    v += trend + (rnd() - 0.5) * noise;
    out.push(v);
  }
  return out;
}

function toPoints(data, x, y, w, h, lo = Math.min(...data), hi = Math.max(...data)) {
  return data.map((v, i) => [x + (w * i) / (data.length - 1), y + h - ((v - lo) / (hi - lo || 1)) * h]);
}

function sparkline(g, x, y, w, h, data, color) {
  const pts = toPoints(data, x, y, w, h);
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, withAlpha(color, 0.22));
  grad.addColorStop(1, withAlpha(color, 0));
  g.beginPath();
  smoothPath(g, pts);
  g.lineTo(x + w, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fillStyle = grad;
  g.fill();
  g.beginPath();
  smoothPath(g, pts);
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

function icon(g, kind, cx, cy, color) {
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 0) {
    for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
      roundRectPath(g, cx + dx - 4, cy + dy - 4, 8, 8, 2);
      g.fill();
    }
  } else if (kind === 1) {
    for (const [dx, h] of [[-7, 8], [0, 15], [7, 11]]) {
      roundRectPath(g, cx + dx - 2.5, cy + 8 - h, 5, h, 2);
      g.fill();
    }
  } else if (kind === 2) {
    g.beginPath();
    g.arc(cx, cy - 4, 5, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy + 12, 9, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  } else if (kind === 3) {
    roundRectPath(g, cx - 10, cy - 7, 20, 15, 4);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 10, cy - 1);
    g.lineTo(cx + 10, cy - 1);
    g.stroke();
  } else if (kind === 4) {
    roundRectPath(g, cx - 8, cy - 10, 16, 20, 3);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 4, cy - 2);
    g.lineTo(cx + 4, cy - 2);
    g.moveTo(cx - 4, cy + 4);
    g.lineTo(cx + 2, cy + 4);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(cx, cy, 4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.setLineDash([3.2, 3.2]);
    g.stroke();
  }
  g.restore();
}

function drawSidebar(g, H) {
  g.fillStyle = WHITE;
  g.fillRect(0, 0, 236, H);
  g.fillStyle = LINE;
  g.fillRect(235, 0, 1, H);

  const logo = g.createLinearGradient(32, 28, 68, 64);
  logo.addColorStop(0, ACCENT);
  logo.addColorStop(1, VIOLET);
  roundRectPath(g, 32, 28, 38, 38, 11);
  g.fillStyle = logo;
  g.fill();
  g.fillStyle = WHITE;
  g.beginPath();
  g.arc(51, 47, 8, 0, Math.PI * 2);
  g.fill();
  label(g, 'Lumen', 82, 55, { size: 24, weight: 700 });

  const items = ['Übersicht', 'Analysen', 'Kunden', 'Umsatz', 'Berichte', 'Einstellungen'];
  items.forEach((name, i) => {
    const y = 106 + i * 56;
    const active = i === 0;
    if (active) {
      roundRectPath(g, 18, y - 4, 200, 46, 12);
      g.fillStyle = withAlpha(ACCENT, 0.1);
      g.fill();
    }
    icon(g, i, 46, y + 19, active ? ACCENT : MUTED);
    label(g, name, 76, y + 25, { size: 17, weight: active ? 650 : 500, color: active ? ACCENT : '#4b5068' });
  });

  roundRectPath(g, 18, H - 150, 200, 112, 16);
  const promo = g.createLinearGradient(18, H - 150, 218, H - 38);
  promo.addColorStop(0, '#eef0ff');
  promo.addColorStop(1, '#f6edff');
  g.fillStyle = promo;
  g.fill();
  label(g, 'Pro-Plan', 36, H - 112, { size: 16, weight: 700 });
  label(g, '14 Tage kostenlos', 36, H - 88, { size: 14, color: MUTED });
  roundRectPath(g, 36, H - 70, 164, 10, 5);
  g.fillStyle = withAlpha(ACCENT, 0.16);
  g.fill();
  roundRectPath(g, 36, H - 70, 104, 10, 5);
  g.fillStyle = ACCENT;
  g.fill();
}

function drawTopBar(g, W) {
  label(g, 'Übersicht', 266, 56, { size: 30, weight: 700 });
  label(g, 'Willkommen zurück, Mara – hier ist deine Woche im Überblick.', 266, 82, { size: 15, color: MUTED });

  roundRectPath(g, W - 560, 28, 320, 46, 23);
  g.fillStyle = WHITE;
  g.fill();
  g.strokeStyle = LINE;
  g.stroke();
  g.strokeStyle = MUTED;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(W - 530, 50, 7, 0, Math.PI * 2);
  g.moveTo(W - 525, 55);
  g.lineTo(W - 519, 61);
  g.stroke();
  label(g, 'Suchen…', W - 505, 56, { size: 16, color: '#9aa0b4' });

  g.beginPath();
  g.arc(W - 190, 51, 23, 0, Math.PI * 2);
  g.fillStyle = WHITE;
  g.fill();
  g.strokeStyle = LINE;
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  g.arc(W - 190, 49, 7, Math.PI, 0);
  g.lineTo(W - 183, 58);
  g.lineTo(W - 197, 58);
  g.closePath();
  g.fillStyle = '#4b5068';
  g.fill();
  g.beginPath();
  g.arc(W - 176, 38, 5, 0, Math.PI * 2);
  g.fillStyle = RED;
  g.fill();

  const av = g.createLinearGradient(W - 140, 26, W - 94, 76);
  av.addColorStop(0, '#ffb457');
  av.addColorStop(1, '#ff6a5c');
  g.beginPath();
  g.arc(W - 118, 51, 23, 0, Math.PI * 2);
  g.fillStyle = av;
  g.fill();
  label(g, 'ML', W - 118, 57, { size: 16, weight: 700, color: WHITE, align: 'center' });
  label(g, 'Mara L.', W - 84, 56, { size: 16, weight: 600 });
}

function drawKpis(g, rnd) {
  const kpis = [
    { name: 'Umsatz', value: '€ 128.430', delta: '+12,4 %', up: true, color: ACCENT },
    { name: 'Neue Kunden', value: '2.481', delta: '+8,1 %', up: true, color: CYAN },
    { name: 'Conversion', value: '4,92 %', delta: '−0,6 %', up: false, color: AMBER },
    { name: 'Aktive Nutzer', value: '18.206', delta: '+21,3 %', up: true, color: VIOLET },
  ];
  const w = 311;
  kpis.forEach((k, i) => {
    const x = 266 + i * (w + 20);
    const y = 112;
    panel(g, x, y, w, 140);
    label(g, k.name, x + 24, y + 38, { size: 16, color: MUTED, weight: 550 });
    label(g, k.value, x + 24, y + 82, { size: 34, weight: 700 });
    const pillColor = k.up ? GREEN : RED;
    roundRectPath(g, x + 24, y + 98, 78, 26, 13);
    g.fillStyle = withAlpha(pillColor, 0.12);
    g.fill();
    label(g, (k.up ? '▲ ' : '▼ ') + k.delta.replace(/^[+−]/, ''), x + 63, y + 116, { size: 13.5, weight: 650, color: pillColor, align: 'center' });
    label(g, 'zur Vorwoche', x + 112, y + 117, { size: 13.5, color: MUTED });
    const data = series(rnd, 14, 10, k.up ? 0.7 : -0.3, 3.2);
    sparkline(g, x + w - 132, y + 28, 108, 48, data, k.color);
  });
}

function drawRevenueChart(g, rnd) {
  const x = 266, y = 276, w = 752, h = 372;
  panel(g, x, y, w, h);
  label(g, 'Umsatzentwicklung', x + 28, y + 46, { size: 20, weight: 700 });
  label(g, 'Letzte 12 Monate im Vergleich zum Vorjahr', x + 28, y + 70, { size: 14, color: MUTED });

  const tabs = ['Woche', 'Monat', 'Jahr'];
  tabs.forEach((t, i) => {
    const tx = x + w - 28 - (tabs.length - i) * 76;
    if (i === 1) {
      roundRectPath(g, tx, y + 28, 70, 34, 10);
      g.fillStyle = INK;
      g.fill();
    }
    label(g, t, tx + 35, y + 50, { size: 14.5, weight: 600, color: i === 1 ? WHITE : MUTED, align: 'center' });
  });

  const cx = x + 84, cy = y + 112, cw = w - 124, ch = 196;
  const cur = series(rnd, 12, 5.2, 0.62, 1.6);
  const prev = series(rnd, 12, 4.4, 0.4, 1.4);
  const lo = 0, hi = Math.max(...cur, ...prev) * 1.12;

  g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = cy + (ch * i) / 4;
    g.strokeStyle = LINE;
    g.setLineDash(i === 4 ? [] : [4, 6]);
    g.beginPath();
    g.moveTo(cx, gy);
    g.lineTo(cx + cw, gy);
    g.stroke();
    label(g, `${Math.round((hi * (4 - i)) / 4)} Tsd.`, cx - 14, gy + 5, { size: 13, color: '#9aa0b4', align: 'right' });
  }
  g.setLineDash([]);

  const months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  months.forEach((m, i) => label(g, m, cx + (cw * i) / 11, cy + ch + 30, { size: 13, color: '#9aa0b4', align: 'center' }));

  const prevPts = toPoints(prev, cx, cy, cw, ch, lo, hi);
  g.beginPath();
  smoothPath(g, prevPts);
  g.strokeStyle = '#c9cde0';
  g.lineWidth = 2.5;
  g.setLineDash([2, 7]);
  g.lineCap = 'round';
  g.stroke();
  g.setLineDash([]);

  const pts = toPoints(cur, cx, cy, cw, ch, lo, hi);
  const fill = g.createLinearGradient(0, cy, 0, cy + ch);
  fill.addColorStop(0, withAlpha(ACCENT, 0.28));
  fill.addColorStop(1, withAlpha(ACCENT, 0));
  g.beginPath();
  smoothPath(g, pts);
  g.lineTo(cx + cw, cy + ch);
  g.lineTo(cx, cy + ch);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  const stroke = g.createLinearGradient(cx, 0, cx + cw, 0);
  stroke.addColorStop(0, ACCENT);
  stroke.addColorStop(1, VIOLET);
  g.beginPath();
  smoothPath(g, pts);
  g.strokeStyle = stroke;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.stroke();

  const hl = 7;
  const [hx, hy] = pts[hl];
  g.setLineDash([5, 6]);
  g.strokeStyle = withAlpha(ACCENT, 0.5);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(hx, hy);
  g.lineTo(hx, cy + ch);
  g.stroke();
  g.setLineDash([]);
  g.beginPath();
  g.arc(hx, hy, 11, 0, Math.PI * 2);
  g.fillStyle = withAlpha(ACCENT, 0.18);
  g.fill();
  g.beginPath();
  g.arc(hx, hy, 6.5, 0, Math.PI * 2);
  g.fillStyle = WHITE;
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = ACCENT;
  g.stroke();

  const tw = 168, th = 76, tx = hx - tw / 2, ty = hy - th - 22;
  g.save();
  g.shadowColor = 'rgba(20,21,31,0.22)';
  g.shadowBlur = 24;
  g.shadowOffsetY = 10;
  roundRectPath(g, tx, ty, tw, th, 14);
  g.fillStyle = INK;
  g.fill();
  g.restore();
  label(g, 'August 2025', tx + 18, ty + 28, { size: 13.5, color: '#a9aec4' });
  label(g, '€ 12.480', tx + 18, ty + 56, { size: 24, weight: 700, color: WHITE });
  roundRectPath(g, tx + tw - 66, ty + 38, 52, 24, 12);
  g.fillStyle = withAlpha(GREEN, 0.22);
  g.fill();
  label(g, '+24,8 %', tx + tw - 40, ty + 55, { size: 13, weight: 700, color: '#4ade80', align: 'center' });
}

function drawDonut(g) {
  const x = 1042, y = 276, w = 528, h = 372;
  panel(g, x, y, w, h);
  label(g, 'Traffic-Quellen', x + 28, y + 46, { size: 20, weight: 700 });
  label(g, 'Besuche nach Kanal', x + 28, y + 70, { size: 14, color: MUTED });

  const parts = [
    { name: 'Direkt', v: 38, c: ACCENT },
    { name: 'Suche', v: 27, c: CYAN },
    { name: 'Social', v: 21, c: VIOLET },
    { name: 'Empfehlung', v: 14, c: AMBER },
  ];
  const cx = x + 150, cy = y + 224, R = 92, r = 62;
  let a0 = -Math.PI / 2;
  const gap = 0.045;
  for (const p of parts) {
    const a1 = a0 + (p.v / 100) * Math.PI * 2;
    g.beginPath();
    g.arc(cx, cy, (R + r) / 2, a0 + gap, a1 - gap);
    g.strokeStyle = p.c;
    g.lineWidth = R - r;
    g.lineCap = 'round';
    g.stroke();
    a0 = a1;
  }
  label(g, '18,2 Tsd.', cx, cy + 4, { size: 26, weight: 700, align: 'center' });
  label(g, 'Besuche', cx, cy + 28, { size: 14, color: MUTED, align: 'center' });

  parts.forEach((p, i) => {
    const ly = y + 148 + i * 52;
    g.beginPath();
    g.arc(x + 292, ly - 5, 7, 0, Math.PI * 2);
    g.fillStyle = p.c;
    g.fill();
    label(g, p.name, x + 312, ly, { size: 16, weight: 550 });
    label(g, `${p.v} %`, x + w - 32, ly, { size: 16, weight: 700, align: 'right' });
    g.fillStyle = LINE;
    g.fillRect(x + 292, ly + 18, w - 324, 1);
  });
}

function drawTable(g, W) {
  const x = 266, y = 676, w = W - 266 - 30, h = 296;
  panel(g, x, y, w, h);
  label(g, 'Letzte Bestellungen', x + 28, y + 44, { size: 20, weight: 700 });
  label(g, 'Alle anzeigen →', x + w - 28, y + 44, { size: 15, weight: 600, color: ACCENT, align: 'right' });

  const cols = [
    { name: 'Bestellung', x: x + 28 },
    { name: 'Kunde', x: x + 190 },
    { name: 'Status', x: x + 520 },
    { name: 'Datum', x: x + 740 },
    { name: 'Betrag', x: x + w - 28, align: 'right' },
  ];
  cols.forEach((c) => label(g, c.name, c.x, y + 86, { size: 13, weight: 650, color: '#9aa0b4', align: c.align }));

  const rows = [
    ['#10482', 'Mara Lindner', 'Bezahlt', '12. Mai 2025', '€ 1.240,00', GREEN, ACCENT],
    ['#10481', 'Jonas Weber', 'Offen', '12. Mai 2025', '€ 389,90', AMBER, CYAN],
    ['#10480', 'Aylin Demir', 'Bezahlt', '11. Mai 2025', '€ 2.015,50', GREEN, VIOLET],
    ['#10479', 'Felix Hartmann', 'Storniert', '11. Mai 2025', '€ 74,00', RED, AMBER],
    ['#10478', 'Sofia Rossi', 'Bezahlt', '10. Mai 2025', '€ 960,00', GREEN, GREEN],
  ];
  rows.forEach((r, i) => {
    const ry = y + 98 + i * 38;
    g.fillStyle = LINE;
    g.fillRect(x + 20, ry, w - 40, 1);
    const base = ry + 25;
    label(g, r[0], cols[0].x, base, { size: 15.5, weight: 600, color: MUTED });
    g.beginPath();
    g.arc(cols[1].x + 13, base - 5, 13, 0, Math.PI * 2);
    g.fillStyle = withAlpha(r[6], 0.16);
    g.fill();
    label(g, r[1].split(' ').map((p) => p[0]).join(''), cols[1].x + 13, base, { size: 11.5, weight: 700, color: r[6], align: 'center' });
    label(g, r[1], cols[1].x + 38, base, { size: 15.5, weight: 600 });
    const pw = 92;
    roundRectPath(g, cols[2].x, base - 20, pw, 26, 13);
    g.fillStyle = withAlpha(r[5], 0.12);
    g.fill();
    label(g, r[2], cols[2].x + pw / 2, base - 2, { size: 13.5, weight: 650, color: r[5], align: 'center' });
    label(g, r[3], cols[3].x, base, { size: 15.5, color: '#4b5068' });
    label(g, r[4], cols[4].x, base, { size: 15.5, weight: 700, align: 'right' });
  });
}

/** Erzeugt einen realistisch wirkenden Dashboard-Screenshot als Platzhalterbild. */
export function createDemoImage() {
  const { w: W, h: H } = DEMO_SIZE;
  const canvas = createCanvas(W, H);
  const g = canvas.getContext('2d');
  const rnd = mulberry32(2025);
  g.fillStyle = PAGE;
  g.fillRect(0, 0, W, H);
  drawSidebar(g, H);
  drawTopBar(g, W);
  drawKpis(g, rnd);
  drawRevenueChart(g, rnd);
  drawDonut(g);
  drawTable(g, W);
  return canvas;
}
