import test from 'node:test';
import assert from 'node:assert/strict';
import { springConstants, stepResponse } from '../js/core/spring.js';
import {
  evaluatePose, makeKeyframe, restPoseAt, findKeyframeAt, defaultKeyframes, normalizePose, REST_POSE,
} from '../js/core/timeline.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (±${eps})`);
const sc = springConstants({ stiffness: 120, damping: 16, mass: 1 });

test('ohne Keyframes gilt die Ruhepose, mit einem Keyframe ist die Pose konstant', () => {
  assert.deepEqual(evaluatePose([], 1, sc), { ...REST_POSE });
  const kf = makeKeyframe(0, { x: 0.2, y: 0.7, zoom: 2, rot: 5, tiltX: 10, tiltY: -10 });
  const p = evaluatePose([kf], 3.3, sc);
  near(p.x, 0.2); near(p.y, 0.7); near(p.zoom, 2); near(p.rot, 5); near(p.tiltX, 10); near(p.tiltY, -10);
});

test('die Pose erreicht das Ziel genau zum Keyframe-Zeitpunkt und bleibt danach dort', () => {
  const kfs = [
    makeKeyframe(0, { x: 0.5, y: 0.5, zoom: 1 }),
    makeKeyframe(2, { x: 0.2, y: 0.8, zoom: 4, rot: 20, tiltY: 30 }),
  ];
  const before = evaluatePose(kfs, 2 - sc.lead - 0.01, sc);
  near(before.x, 0.5, 1e-9); near(before.zoom, 1, 1e-9);
  const at = evaluatePose(kfs, 2, sc);
  near(at.x, 0.2, 1e-9); near(at.y, 0.8, 1e-9); near(at.zoom, 4, 1e-9); near(at.rot, 20, 1e-9); near(at.tiltY, 30, 1e-9);
  const late = evaluatePose(kfs, 8, sc);
  near(late.x, 0.2, 1e-5); near(late.zoom, 4, 1e-4);
});

test('der Zoom wird logarithmisch interpoliert', () => {
  const kfs = [makeKeyframe(0, { zoom: 1 }), makeKeyframe(3, { zoom: 4 })];
  const t = 3 - sc.lead / 2;
  const s = stepResponse(t - (3 - sc.lead), sc);
  near(evaluatePose(kfs, t, sc).zoom, Math.exp(s * Math.log(4)), 1e-9);
});

test('die Bewegung ist über mehrere Keyframes stetig (keine Sprünge)', () => {
  const kfs = [
    makeKeyframe(0, { x: 0.5, zoom: 1, tiltY: -20 }),
    makeKeyframe(1, { x: 0.3, zoom: 3, tiltY: 20 }),
    makeKeyframe(1.2, { x: 0.8, zoom: 1.5, tiltY: 0 }),
    makeKeyframe(3, { x: 0.5, zoom: 1, tiltY: -20 }),
  ];
  let prev = evaluatePose(kfs, 0, sc);
  for (let t = 1 / 240; t <= 5; t += 1 / 240) {
    const p = evaluatePose(kfs, t, sc);
    assert.ok(Math.abs(p.x - prev.x) < 0.03, `x-Sprung bei t=${t}`);
    assert.ok(Math.abs(p.zoom - prev.zoom) < 0.12, `zoom-Sprung bei t=${t}`);
    assert.ok(Math.abs(p.tiltY - prev.tiltY) < 2.5, `tilt-Sprung bei t=${t}`);
    prev = p;
  }
});

test('restPoseAt und findKeyframeAt', () => {
  const kfs = defaultKeyframes();
  assert.equal(restPoseAt(kfs, 0).zoom, 1);
  assert.equal(restPoseAt(kfs, 3.1).zoom, kfs[2].zoom);
  assert.equal(restPoseAt(kfs, 99).tiltX, kfs[3].tiltX);
  assert.equal(findKeyframeAt(kfs, 3.005, 0.02).id, 'kf-zoom');
  assert.equal(findKeyframeAt(kfs, 4, 0.02), null);
});

test('normalizePose begrenzt Werte und ersetzt ungültige durch die Ruhepose', () => {
  const p = normalizePose({ zoom: 100, tiltX: -500, rot: NaN, x: undefined });
  assert.equal(p.zoom, 8);
  assert.equal(p.tiltX, -60);
  assert.equal(p.rot, 0);
  assert.equal(p.x, 0.5);
});
