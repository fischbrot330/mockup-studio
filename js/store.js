import { clamp, deepClone, getPath, setPath } from './core/math.js';
import { findKeyframeAt, makeKeyframe, normalizePose, poseOf, sortKeyframes, CHANNELS } from './core/timeline.js';
import { LIMITS, PALETTES, SPRING_PRESETS, sanitizeKeyframes, sanitizeState } from './config.js';

export const COALESCE_MS = 600;
export const MAX_HISTORY = 100;
export const MIN_KF_GAP = 0.01;

const same = (a, b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

/**
 * Zentraler Zustand mit Undo/Redo. Änderungen laufen über `set`/`patch`/Keyframe-Funktionen;
 * aufeinanderfolgende Änderungen am selben Wert (Slider ziehen) werden zu einem Schritt zusammengefasst.
 * `store.state` ist nach Undo/Redo ein neues Objekt – Referenzen nicht zwischenspeichern.
 */
export function createStore(initial, { now = () => performance.now() } = {}) {
  let state = sanitizeState(initial);
  const ui = { selectedKf: null };
  const listeners = new Set();
  let past = [];
  let future = [];
  let lastKey = null;
  let lastTime = -Infinity;

  const emit = (meta) => {
    for (const fn of [...listeners]) fn(state, meta);
  };

  function checkpoint(key) {
    const t = now();
    const merge = key != null && key === lastKey && t - lastTime < COALESCE_MS;
    lastTime = t;
    lastKey = key;
    if (merge) return;
    past.push(JSON.stringify(state));
    if (past.length > MAX_HISTORY) past.shift();
    future = [];
  }

  function lastKeyframeTime() {
    return state.keyframes.reduce((m, k) => Math.max(m, k.t), 0);
  }

  function coerce(path, value) {
    const limit = LIMITS[path];
    if (!limit) return value;
    let [lo, hi] = limit;
    if (path === 'duration') lo = Math.max(lo, lastKeyframeTime());
    const n = Number(value);
    return clamp(Number.isFinite(n) ? n : lo, lo, hi);
  }

  // Abgeleitete Felder, die immer zu den Rohwerten passen müssen (Preset-Anzeige).
  function derive(paths) {
    const touched = (prefix) => paths.some((p) => p === prefix || p.startsWith(`${prefix}.`));
    if (touched('physics.stiffness') || touched('physics.damping') || touched('physics.mass')) {
      const { stiffness, damping, mass } = state.physics;
      const hit = SPRING_PRESETS.find((p) => p.stiffness === stiffness && p.damping === damping && p.mass === mass);
      state.physics.preset = hit ? hit.id : 'custom';
    }
    if (touched('background.palette')) {
      const cols = state.background.palette.join().toLowerCase();
      const hit = PALETTES.find((p) => p.colors.join().toLowerCase() === cols);
      state.background.paletteId = hit ? hit.id : 'custom';
    }
  }

  function patch(changes, { history = true, key = null } = {}) {
    const next = {};
    const paths = [];
    for (const [path, raw] of Object.entries(changes)) {
      const value = coerce(path, raw);
      if (!same(getPath(state, path), value)) {
        next[path] = value;
        paths.push(path);
      }
    }
    if (!paths.length) return false;
    if (history) checkpoint(key ?? `patch:${paths.join(',')}`);
    for (const path of paths) setPath(state, path, deepClone(next[path]));
    derive(paths);
    emit({ kind: 'state', paths });
    return true;
  }

  const set = (path, value, opts = {}) => patch({ [path]: value }, { key: `set:${path}`, ...opts });

  function restore(json) {
    state = JSON.parse(json);
    if (ui.selectedKf && !state.keyframes.some((k) => k.id === ui.selectedKf)) ui.selectedKf = null;
    emit({ kind: 'state', paths: null });
  }

  function undo() {
    if (!past.length) return false;
    future.push(JSON.stringify(state));
    restore(past.pop());
    lastKey = null;
    return true;
  }

  function redo() {
    if (!future.length) return false;
    past.push(JSON.stringify(state));
    restore(future.pop());
    lastKey = null;
    return true;
  }

  /** Ersetzt den kompletten Zustand (Projekt laden, Zurücksetzen). */
  function replace(next, { history = true } = {}) {
    if (history) checkpoint(null);
    else {
      past = [];
      future = [];
      lastKey = null;
    }
    state = sanitizeState(next);
    ui.selectedKf = null;
    emit({ kind: 'state', paths: null });
  }

  function spacedTime(kfs, id, t) {
    let out = t;
    for (let i = 0; i < 4; i++) {
      const hit = kfs.find((k) => k.id !== id && Math.abs(k.t - out) < MIN_KF_GAP);
      if (!hit) break;
      out = out >= hit.t ? hit.t + MIN_KF_GAP : hit.t - MIN_KF_GAP;
    }
    return clamp(out, 0, state.duration);
  }

  function updateKeyframe(id, changes, { history = true, key = null } = {}) {
    const kf = state.keyframes.find((k) => k.id === id);
    if (!kf) return null;
    const pose = normalizePose({ ...poseOf(kf), ...changes });
    const t = changes.t === undefined ? kf.t : spacedTime(state.keyframes, id, clamp(Number(changes.t) || 0, 0, state.duration));
    const unchanged = t === kf.t && CHANNELS.every((c) => pose[c] === kf[c]);
    if (unchanged) return kf;
    if (history) checkpoint(key ?? `kf:${id}`);
    Object.assign(kf, pose, { t });
    sortKeyframes(state.keyframes);
    emit({ kind: 'state', paths: ['keyframes'] });
    return kf;
  }

  function addKeyframe(t, pose, { history = true, select = true } = {}) {
    const tt = clamp(Number(t) || 0, 0, state.duration);
    const existing = findKeyframeAt(state.keyframes, tt, 1 / 60);
    if (existing) {
      if (select) selectKeyframe(existing.id);
      return updateKeyframe(existing.id, normalizePose(pose), { history });
    }
    if (history) checkpoint(null);
    const kf = makeKeyframe(spacedTime(state.keyframes, null, tt), pose);
    state.keyframes.push(kf);
    sortKeyframes(state.keyframes);
    if (select) ui.selectedKf = kf.id;
    emit({ kind: 'state', paths: ['keyframes'] });
    return kf;
  }

  function removeKeyframe(id, { history = true } = {}) {
    if (state.keyframes.length <= 1) return false;
    const idx = state.keyframes.findIndex((k) => k.id === id);
    if (idx < 0) return false;
    if (history) checkpoint(null);
    state.keyframes.splice(idx, 1);
    if (ui.selectedKf === id) ui.selectedKf = state.keyframes[Math.min(idx, state.keyframes.length - 1)].id;
    emit({ kind: 'state', paths: ['keyframes'] });
    return true;
  }

  /** Setzt die Pose des letzten Keyframes auf die des ersten (nahtloser Loop). Bei nur einem Keyframe wird ein Endpunkt ergänzt. */
  function closeLoop() {
    const kfs = state.keyframes;
    const first = kfs[0];
    if (kfs.length === 1) {
      return addKeyframe(Math.max(first.t + 0.5, state.duration - 0.8), poseOf(first), { select: true });
    }
    return updateKeyframe(kfs[kfs.length - 1].id, poseOf(first), { key: null });
  }

  function replaceKeyframes(list, { history = true } = {}) {
    if (history) checkpoint(null);
    state.keyframes = sanitizeKeyframes(list, state.duration, state.keyframes);
    emit({ kind: 'state', paths: ['keyframes'] });
  }

  function selectKeyframe(id) {
    if (ui.selectedKf === id) return;
    ui.selectedKf = id;
    emit({ kind: 'ui', paths: ['ui.selectedKf'] });
  }

  return {
    get state() { return state; },
    ui,
    get(path) { return getPath(state, path); },
    set,
    patch,
    replace,
    undo,
    redo,
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    clearHistory() { past = []; future = []; lastKey = null; },
    addKeyframe,
    updateKeyframe,
    removeKeyframe,
    replaceKeyframes,
    closeLoop,
    selectKeyframe,
    selectedKeyframe() { return state.keyframes.find((k) => k.id === ui.selectedKf) ?? null; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
