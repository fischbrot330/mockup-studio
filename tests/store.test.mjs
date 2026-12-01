import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, COALESCE_MS, MIN_KF_GAP } from '../js/store.js';
import { createDefaultState, sanitizeState, SPRING_PRESETS, PALETTES } from '../js/config.js';

function makeStore() {
  let clock = 0;
  const store = createStore(createDefaultState(), { now: () => clock });
  return { store, advance: (ms) => { clock += ms; } };
}

test('Standardzustand ist gültig und unverändert durch sanitizeState', () => {
  const def = createDefaultState();
  assert.deepEqual(sanitizeState(def), def);
});

test('sanitizeState repariert kaputte und fremde Daten', () => {
  const s = sanitizeState({
    format: 'unbekannt',
    duration: 9999,
    card: { margin: 'viel', radius: -5, frame: { type: 'x' } },
    shadow: 7,
    background: { type: 'mesh', palette: ['rot'], mesh: 5 },
    keyframes: [{ t: 99, zoom: 1000 }, null, { id: 'a', t: -3, x: 'foo' }],
    export: { fps: 24, watermark: { text: 'x'.repeat(500) } },
  });
  assert.equal(s.format, '16:9');
  assert.equal(s.duration, 60);
  assert.equal(s.card.margin, createDefaultState().card.margin);
  assert.equal(s.card.radius, 0);
  assert.equal(s.card.frame.type, 'browser');
  assert.equal(s.shadow.elevation, 64);
  assert.equal(s.background.palette.length, 5);
  assert.equal(s.background.mesh.blobs, 6);
  assert.equal(s.export.fps, 60);
  assert.equal(s.export.watermark.text.length, 80);
  assert.equal(s.keyframes.length, 2);
  assert.ok(s.keyframes.every((k) => k.t >= 0 && k.t <= s.duration && k.zoom <= 8));
  assert.ok(s.keyframes[0].t <= s.keyframes[1].t);
});

test('set begrenzt Werte, ignoriert unveränderte und meldet Änderungen', () => {
  const { store } = makeStore();
  const seen = [];
  store.subscribe((_, meta) => seen.push(meta));
  assert.equal(store.set('card.radius', 500), true);
  assert.equal(store.get('card.radius'), 80);
  assert.equal(store.set('card.radius', 80), false);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].paths, ['card.radius']);
});

test('Undo/Redo fasst schnelle Änderungen am selben Wert zusammen', () => {
  const { store, advance } = makeStore();
  for (let v = 10; v <= 20; v++) {
    store.set('card.radius', v);
    advance(30);
  }
  advance(COALESCE_MS + 10);
  store.set('card.radius', 40);
  assert.equal(store.undo(), true);
  assert.equal(store.get('card.radius'), 20);
  assert.equal(store.undo(), true);
  assert.equal(store.get('card.radius'), 26);
  assert.equal(store.undo(), false);
  assert.equal(store.redo(), true);
  assert.equal(store.get('card.radius'), 20);
  store.set('card.margin', 0.2);
  assert.equal(store.canRedo, false);
});

test('Physik-Preset und Palette werden aus den Rohwerten abgeleitet', () => {
  const { store } = makeStore();
  assert.equal(store.get('physics.preset'), 'balanced');
  store.set('physics.stiffness', 133);
  assert.equal(store.get('physics.preset'), 'custom');
  const bouncy = SPRING_PRESETS.find((p) => p.id === 'bouncy');
  store.patch({ 'physics.stiffness': bouncy.stiffness, 'physics.damping': bouncy.damping, 'physics.mass': bouncy.mass });
  assert.equal(store.get('physics.preset'), 'bouncy');

  store.set('background.palette.2', '#123456');
  assert.equal(store.get('background.paletteId'), 'custom');
  store.set('background.palette', [...PALETTES[2].colors]);
  assert.equal(store.get('background.paletteId'), PALETTES[2].id);
});

test('Die Dauer kann nicht kürzer als der letzte Keyframe werden', () => {
  const { store } = makeStore();
  const last = store.state.keyframes.at(-1).t;
  store.set('duration', 1);
  assert.equal(store.get('duration'), last);
});

test('Keyframes: hinzufügen, verschieben, sortieren, Abstand wahren, löschen', () => {
  const { store } = makeStore();
  const n = store.state.keyframes.length;
  const a = store.addKeyframe(2, { x: 0.2, y: 0.7, zoom: 3 });
  assert.equal(store.state.keyframes.length, n + 1);
  assert.equal(store.ui.selectedKf, a.id);
  assert.ok(store.state.keyframes.every((k, i, arr) => i === 0 || arr[i - 1].t <= k.t));

  const again = store.addKeyframe(2.005, { zoom: 5 });
  assert.equal(again.id, a.id, 'nahe am bestehenden Keyframe wird dieser aktualisiert');
  assert.equal(store.state.keyframes.length, n + 1);

  store.updateKeyframe(a.id, { t: 0 });
  const first = store.state.keyframes[0];
  const other = store.state.keyframes[1];
  assert.ok(Math.abs(first.t - other.t) >= MIN_KF_GAP - 1e-9);

  assert.equal(store.removeKeyframe(a.id), true);
  assert.equal(store.state.keyframes.length, n);
  store.undo();
  assert.equal(store.state.keyframes.length, n + 1);
});

test('Der letzte Keyframe kann nicht gelöscht werden; closeLoop schließt die Schleife', () => {
  const { store } = makeStore();
  const [first] = store.state.keyframes;
  store.updateKeyframe(store.state.keyframes.at(-1).id, { zoom: 3, tiltY: 5 });
  store.closeLoop();
  const last = store.state.keyframes.at(-1);
  assert.equal(last.zoom, first.zoom);
  assert.equal(last.tiltY, first.tiltY);

  for (const kf of [...store.state.keyframes]) store.removeKeyframe(kf.id);
  assert.equal(store.state.keyframes.length, 1);
});

test('replace lädt einen Zustand und lässt sich rückgängig machen', () => {
  const { store } = makeStore();
  const other = createDefaultState();
  other.format = '9:16';
  store.replace(other);
  assert.equal(store.get('format'), '9:16');
  store.undo();
  assert.equal(store.get('format'), '16:9');
});
