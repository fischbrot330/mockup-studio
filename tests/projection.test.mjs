import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, focusForAnchor } from '../js/core/projection.js';
import { mulberry32 } from '../js/core/math.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (±${eps})`);
const base = { cardW: 1400, cardH: 900, canvasW: 1920, canvasH: 1080, scale: 1, perspective: 0.4 };
const pose = (o = {}) => ({ x: 0.5, y: 0.5, zoom: 1, rot: 0, tiltX: 0, tiltY: 0, ...o });
const cam = (p, extra = {}) => makeCamera({ ...base, pose: pose(p), ...extra });

test('ohne Neigung liegt die Kartenmitte in der Canvas-Mitte, Zoom skaliert gleichmäßig', () => {
  const c1 = cam({});
  const [x, y] = c1.project(0, 0);
  near(x, 960); near(y, 540);
  const [rx] = c1.project(700, 0);
  near(rx, 960 + 700);
  const c2 = cam({ zoom: 2 });
  near(c2.project(700, 0)[0], 960 + 1400);
});

test('der Backing-Store-Faktor skaliert alle Screen-Koordinaten', () => {
  const full = cam({ tiltX: 10, tiltY: -15 }).project(300, -200);
  const half = cam({ tiltX: 10, tiltY: -15 }, { scale: 0.5 }).project(300, -200);
  near(half[0], full[0] / 2, 1e-9); near(half[1], full[1] / 2, 1e-9);
});

test('der Fokuspunkt liegt immer in der Canvas-Mitte, auch bei Kippung und Rotation', () => {
  const rnd = mulberry32(7);
  for (let i = 0; i < 50; i++) {
    const p = pose({
      x: rnd() * 1.4 - 0.2, y: rnd() * 1.4 - 0.2, zoom: 0.5 + rnd() * 4,
      rot: rnd() * 90 - 45, tiltX: rnd() * 80 - 40, tiltY: rnd() * 80 - 40,
    });
    const c = cam(p);
    const [x, y] = c.project((p.x - 0.5) * base.cardW, (p.y - 0.5) * base.cardH);
    near(x, 960, 1e-6); near(y, 540, 1e-6);
  }
});

test('project und unproject sind Umkehrfunktionen', () => {
  const rnd = mulberry32(11);
  for (let i = 0; i < 50; i++) {
    const p = pose({
      x: rnd(), y: rnd(), zoom: 0.6 + rnd() * 3,
      rot: rnd() * 60 - 30, tiltX: rnd() * 70 - 35, tiltY: rnd() * 70 - 35,
    });
    const c = cam(p, { perspective: rnd() });
    const u = (rnd() - 0.5) * base.cardW, v = (rnd() - 0.5) * base.cardH;
    const [x, y] = c.project(u, v);
    const [u2, v2] = c.unproject(x, y);
    near(u2, u, 1e-6); near(v2, v, 1e-6);
  }
});

test('focusForAnchor hält den gegriffenen Punkt unter der Maus', () => {
  const p = pose({ x: 0.4, y: 0.55, zoom: 1.8, rot: 12, tiltX: 18, tiltY: -22 });
  const c = cam(p);
  const grab = [700, 400];
  const local = c.unproject(...grab);
  const target = [grab[0] + 140, grab[1] - 90];
  const f = focusForAnchor(c, local, target, base.cardW, base.cardH);
  const moved = cam({ ...p, x: f.x, y: f.y });
  const [sx, sy] = moved.project(...local);
  near(sx, target[0], 1e-6); near(sy, target[1], 1e-6);
});

test('Kippen um Y lässt die abgewandte Seite kleiner erscheinen', () => {
  const c = cam({ tiltY: 30 });
  const left = c.weight(-700, 0);
  const right = c.weight(700, 0);
  assert.ok(right > left, 'positive Neigung Y: rechte Seite entfernt sich (größeres w = kleiner)');
});

test('Schattenmatrix ohne Neigung verschiebt die Karte nur um den Lichtversatz', () => {
  const c = cam({});
  const light = [0, 0.5];
  const e = 40;
  const [a, b, cc, d, tx, ty] = c.shadowMatrix(e, light);
  const sc = 1 / (1 + e / c.distance);
  near(a, sc); near(d, sc); near(b, 0); near(cc, 0);
  near(tx, 960); near(ty, 540 + 0.5 * e * sc);
});

test('der Umriss besteht aus 4·(seg+1) Punkten und liegt im projizierten Kartenrechteck', () => {
  const c = cam({});
  const pts = c.outline(40, 5);
  assert.equal(pts.length, 24);
  for (const [x, y] of pts) {
    assert.ok(x >= 960 - 700 - 1e-9 && x <= 960 + 700 + 1e-9);
    assert.ok(y >= 540 - 450 - 1e-9 && y <= 540 + 450 + 1e-9);
  }
});
