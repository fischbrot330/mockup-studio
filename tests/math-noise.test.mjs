import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoise } from '../js/core/noise.js';
import {
  clamp, hexToRgb, rgbToHex, mixHex, hslToHex, hexToHsl, formatTime, getPath, setPath, mergeDefaults, mulberry32,
} from '../js/core/math.js';

test('Rauschen ist deterministisch pro Seed und bleibt im Bereich', () => {
  const a = createNoise(42), b = createNoise(42), c = createNoise(43);
  let diff = 0;
  for (let i = 0; i < 400; i++) {
    const x = i * 0.137, y = i * 0.071;
    assert.equal(a.noise2(x, y), b.noise2(x, y));
    assert.equal(a.noise3(x, y, 1.3), b.noise3(x, y, 1.3));
    const v2 = a.noise2(x, y), v3 = a.noise3(x, y, 0.5);
    assert.ok(Math.abs(v2) <= 1.0001 && Math.abs(v3) <= 1.0001);
    diff += Math.abs(v2 - c.noise2(x, y));
  }
  assert.ok(diff > 1, 'verschiedene Seeds liefern verschiedene Muster');
});

test('Rauschen auf einem Kreis ist nahtlos periodisch (Schleifen-Hintergründe)', () => {
  const n = createNoise(5);
  const at = (phase) => n.noise3(3.2, Math.cos(phase * Math.PI * 2) * 0.8, Math.sin(phase * Math.PI * 2) * 0.8);
  assert.ok(Math.abs(at(0) - at(1)) < 1e-9);
  assert.ok(Math.abs(at(0.25) - at(1.25)) < 1e-9);
});

test('Farbhelfer: Hex <-> RGB <-> HSL', () => {
  assert.deepEqual(hexToRgb('#ff8000'), { r: 255, g: 128, b: 0 });
  assert.deepEqual(hexToRgb('#f80'), { r: 255, g: 136, b: 0 });
  assert.equal(rgbToHex(255, 128.4, -5), '#ff8000');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(hslToHex(0, 1, 0.5), '#ff0000');
  const { h, s, l } = hexToHsl('#3366cc');
  assert.equal(hslToHex(h, s, l), '#3366cc');
});

test('formatTime rundet auf Hundertstel ohne 60,00-Fehler', () => {
  assert.equal(formatTime(0), '0:00.00');
  assert.equal(formatTime(83.456), '1:23.46');
  assert.equal(formatTime(59.999), '1:00.00');
});

test('Pfad-Helfer und mergeDefaults', () => {
  const o = { a: { b: 1 } };
  setPath(o, 'a.c.d', 5);
  assert.equal(getPath(o, 'a.c.d'), 5);
  assert.equal(getPath(o, 'x.y'), undefined);
  const merged = mergeDefaults({ a: { b: 7 } }, { a: { b: 1, z: 2 }, q: [1, 2] });
  assert.deepEqual(merged, { a: { b: 7, z: 2 }, q: [1, 2] });
});

test('mulberry32 ist reproduzierbar und liegt in [0, 1)', () => {
  const r1 = mulberry32(9), r2 = mulberry32(9);
  for (let i = 0; i < 100; i++) {
    const v = r1();
    assert.equal(v, r2());
    assert.ok(v >= 0 && v < 1);
  }
  assert.equal(clamp(5, 0, 3), 3);
});
