import { clamp, uid } from './math.js';
import { stepResponse } from './spring.js';

/**
 * Keyframe-Modell. Ein Keyframe ist flach aufgebaut:
 *   { id, t, x, y, zoom, rot, tiltX, tiltY }
 * x/y = Fokuspunkt auf dem Bild (0..1, 0.5 = Mitte, auch außerhalb erlaubt),
 * zoom = Faktor, rot = Rotation in Grad (Roll), tiltX/tiltY = 3D-Kippung in Grad.
 */
export const CHANNELS = ['x', 'y', 'zoom', 'rot', 'tiltX', 'tiltY'];

export const POSE_LIMITS = {
  x: [-1, 2],
  y: [-1, 2],
  zoom: [0.25, 8],
  rot: [-180, 180],
  tiltX: [-60, 60],
  tiltY: [-60, 60],
};

export const REST_POSE = Object.freeze({ x: 0.5, y: 0.5, zoom: 1, rot: 0, tiltX: 0, tiltY: 0 });

export function normalizePose(p = {}) {
  const out = {};
  for (const ch of CHANNELS) {
    const [lo, hi] = POSE_LIMITS[ch];
    out[ch] = clamp(Number.isFinite(p[ch]) ? p[ch] : REST_POSE[ch], lo, hi);
  }
  return out;
}

export function poseOf(kf) {
  return { x: kf.x, y: kf.y, zoom: kf.zoom, rot: kf.rot, tiltX: kf.tiltX, tiltY: kf.tiltY };
}

// Der Zoom wird logarithmisch interpoliert, damit 1x -> 4x gleich schnell wirkt wie 4x -> 16x.
export function poseToVec(p) {
  return [p.x, p.y, Math.log(Math.max(1e-3, p.zoom)), p.rot, p.tiltX, p.tiltY];
}

export function vecToPose(v) {
  return { x: v[0], y: v[1], zoom: Math.exp(v[2]), rot: v[3], tiltX: v[4], tiltY: v[5] };
}

export function makeKeyframe(t, pose, id = uid()) {
  return { id, t: Math.max(0, t), ...normalizePose(pose) };
}

export function sortKeyframes(kfs) {
  return kfs.sort((a, b) => a.t - b.t);
}

/**
 * Pose zur Zeit t. `kfs` muss nach t sortiert sein.
 *
 * Der erste Keyframe ist die Ruhepose. Jeder weitere Keyframe löst einen Federsprung
 * von der vorherigen zur eigenen Pose aus. Der Sprung startet `sc.lead` Sekunden vor
 * der Keyframe-Zeit, sodass die Pose zum Keyframe-Zeitpunkt zum ersten Mal erreicht wird.
 */
export function evaluatePose(kfs, t, sc) {
  if (kfs.length === 0) return { ...REST_POSE };
  const out = poseToVec(kfs[0]);
  let prev = out.slice();
  for (let k = 1; k < kfs.length; k++) {
    const tau = t - Math.max(0, kfs[k].t - sc.lead);
    if (tau <= 0) break;
    const s = stepResponse(tau, sc);
    const cur = poseToVec(kfs[k]);
    for (let c = 0; c < 6; c++) out[c] += (cur[c] - prev[c]) * s;
    prev = cur;
  }
  return vecToPose(out);
}

/** Ziel-Pose, die zum Zeitpunkt t gilt, wenn alle Federn eingeschwungen wären. */
export function restPoseAt(kfs, t) {
  if (kfs.length === 0) return { ...REST_POSE };
  let idx = 0;
  for (let i = 0; i < kfs.length; i++) if (kfs[i].t <= t + 1e-9) idx = i;
  return poseOf(kfs[idx]);
}

/** Nächster Keyframe innerhalb von `eps` Sekunden um t (oder null). */
export function findKeyframeAt(kfs, t, eps = 1 / 60) {
  let best = null;
  let bestD = eps;
  for (const kf of kfs) {
    const d = Math.abs(kf.t - t);
    if (d <= bestD) {
      best = kf;
      bestD = d;
    }
  }
  return best;
}

export function defaultKeyframes() {
  return [
    makeKeyframe(0, { x: 0.5, y: 0.5, zoom: 1, rot: 0, tiltX: 16, tiltY: -24 }, 'kf-start'),
    makeKeyframe(1.4, { x: 0.5, y: 0.5, zoom: 1.04, rot: 0, tiltX: 7, tiltY: 15 }, 'kf-swing'),
    makeKeyframe(3.0, { x: 0.36, y: 0.3, zoom: 2.3, rot: -1.5, tiltX: 3, tiltY: 8 }, 'kf-zoom'),
    makeKeyframe(5.2, { x: 0.5, y: 0.5, zoom: 1, rot: 0, tiltX: 16, tiltY: -24 }, 'kf-end'),
  ];
}
