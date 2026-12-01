import test from 'node:test';
import assert from 'node:assert/strict';
import { springConstants, stepResponse, settleTime, overshoot, sampleStep } from '../js/core/spring.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (±${eps})`);

const PRESETS = {
  unterdaempft: { stiffness: 120, damping: 16, mass: 1 },
  kritisch: { stiffness: 200, damping: 2 * Math.sqrt(200), mass: 1 },
  ueberdaempft: { stiffness: 80, damping: 40, mass: 1 },
};

test('Sprungantwort startet bei 0 (Position und Geschwindigkeit) und konvergiert gegen 1', () => {
  for (const [name, p] of Object.entries(PRESETS)) {
    const sc = springConstants(p);
    assert.equal(stepResponse(0, sc), 0, name);
    assert.ok(stepResponse(1e-3, sc) < 1e-3, `${name}: Geschwindigkeit bei 0 muss 0 sein`);
    near(stepResponse(30, sc), 1, 1e-6);
  }
});

test('unterdämpft: erster Durchgang durch das Ziel genau bei lead, Überschwingen wie berechnet', () => {
  const sc = springConstants(PRESETS.unterdaempft);
  assert.equal(sc.kind, 'under');
  near(stepResponse(sc.lead, sc), 1, 1e-9);
  assert.ok(stepResponse(sc.lead * 0.98, sc) < 1);
  let peak = 0;
  for (let t = 0; t < 3; t += 1e-3) peak = Math.max(peak, stepResponse(t, sc));
  near(peak - 1, overshoot(sc), 2e-4);
});

test('kritisch und überdämpft: monoton ohne Überschwingen, lead = 98 % des Wegs', () => {
  for (const key of ['kritisch', 'ueberdaempft']) {
    const sc = springConstants(PRESETS[key]);
    assert.notEqual(sc.kind, 'under');
    assert.equal(overshoot(sc), 0);
    let prev = 0;
    for (let t = 0; t < 6; t += 1e-3) {
      const s = stepResponse(t, sc);
      assert.ok(s >= prev - 1e-12 && s <= 1 + 1e-12, `${key} @${t}`);
      prev = s;
    }
    near(stepResponse(sc.lead, sc), 0.98, 1e-6);
  }
});

test('settleTime: danach bleibt die Abweichung dauerhaft unter eps', () => {
  for (const p of Object.values(PRESETS)) {
    const sc = springConstants(p);
    const ts = settleTime(sc, 0.01);
    for (let t = ts; t < ts + 4; t += 0.005) {
      assert.ok(Math.abs(1 - stepResponse(t, sc)) <= 0.01 + 1e-9, `t=${t}`);
    }
  }
});

test('sampleStep liefert n Werte von 0 bis zur Endzeit', () => {
  const sc = springConstants(PRESETS.unterdaempft);
  const s = sampleStep(sc, 2, 50);
  assert.equal(s.length, 50);
  assert.equal(s[0], 0);
  near(s[49], stepResponse(2, sc), 1e-6);
});
