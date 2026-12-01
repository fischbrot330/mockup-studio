import { clamp, deepClone, mergeDefaults } from './core/math.js';
import { CHANNELS, defaultKeyframes, makeKeyframe, sortKeyframes } from './core/timeline.js';

export const APP_NAME = 'Mockup Studio';
export const STATE_VERSION = 1;
export const STORAGE_KEY = 'mockup-studio:v1:project';
export const PREFS_KEY = 'mockup-studio:v1:prefs';
export const DB_NAME = 'mockup-studio';

/** Designgröße in Pixeln. Der Export skaliert so, dass die kürzere Kante der gewählten Auflösung entspricht. */
export const FORMATS = {
  '16:9': { id: '16:9', label: '16:9', w: 1920, h: 1080, hint: 'Querformat · YouTube, Desktop, Präsentationen' },
  '9:16': { id: '9:16', label: '9:16', w: 1080, h: 1920, hint: 'Hochformat · Reels, TikTok, Stories, Shorts' },
  '1:1': { id: '1:1', label: '1:1', w: 1080, h: 1080, hint: 'Quadrat · Feed-Posts, Profilbilder' },
  '4:5': { id: '4:5', label: '4:5', w: 1080, h: 1350, hint: 'Hochformat · Instagram- und LinkedIn-Feed' },
};

export const RESOLUTIONS = {
  '720p': { id: '720p', label: '720p (HD)', short: 720 },
  '1080p': { id: '1080p', label: '1080p (Full HD)', short: 1080 },
};

export const FPS_OPTIONS = [30, 60];

export const FRAME_TYPES = [
  { value: 'browser', label: 'Browser' },
  { value: 'window', label: 'Fenster' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'none', label: 'Ohne' },
];

export const FRAME_THEMES = [
  { value: 'dark', label: 'Dunkel' },
  { value: 'light', label: 'Hell' },
];

export const BACKGROUND_TYPES = [
  { value: 'mesh', label: 'Mesh' },
  { value: 'particles', label: 'Partikel' },
  { value: 'waves', label: 'Wellen' },
  { value: 'gradient', label: 'Verlauf' },
];

export const WATERMARK_POSITIONS = [
  { value: 'tl', label: 'Oben links' },
  { value: 'tc', label: 'Oben mittig' },
  { value: 'tr', label: 'Oben rechts' },
  { value: 'bl', label: 'Unten links' },
  { value: 'bc', label: 'Unten mittig' },
  { value: 'br', label: 'Unten rechts' },
];

export const CONTAINER_OPTIONS = [
  { value: 'auto', label: 'Automatisch' },
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
];

/** Palette: [dunkler Grund, Mittelton, Akzent 1, Akzent 2, Akzent 3] */
export const PALETTES = [
  { id: 'midnight', name: 'Mitternacht', colors: ['#080a1c', '#141a45', '#5b6cff', '#9b5cf6', '#22d3ee'] },
  { id: 'aurora', name: 'Aurora', colors: ['#04141a', '#0a2f35', '#2dd4bf', '#34d399', '#818cf8'] },
  { id: 'sunset', name: 'Sunset', colors: ['#1a0a18', '#3d1236', '#ff6a5c', '#ffb457', '#e04b9a'] },
  { id: 'neon', name: 'Neon', colors: ['#07030f', '#150633', '#ff2bd6', '#00e5ff', '#b6ff3b'] },
  { id: 'ocean', name: 'Ozean', colors: ['#021220', '#06335a', '#0ea5e9', '#38bdf8', '#2dd4bf'] },
  { id: 'graphite', name: 'Graphit', colors: ['#0d0e12', '#1f2128', '#6366f1', '#8b93a7', '#c4c8d4'] },
  { id: 'candy', name: 'Candy', colors: ['#1d1035', '#3f1f6b', '#f472b6', '#c084fc', '#67e8f9'] },
  { id: 'forest', name: 'Wald', colors: ['#06130b', '#10301d', '#4ade80', '#a3e635', '#2dd4bf'] },
  { id: 'paper', name: 'Papier', colors: ['#f6f3ec', '#e8e2d4', '#ff8a5b', '#7b93ff', '#f4c95d'] },
];

export const PALETTE_SLOT_LABELS = ['Grund', 'Mittelton', 'Akzent 1', 'Akzent 2', 'Akzent 3'];

export const SPRING_PRESETS = [
  { id: 'soft', name: 'Weich', stiffness: 50, damping: 16, mass: 1 },
  { id: 'balanced', name: 'Ausgewogen', stiffness: 120, damping: 16, mass: 1 },
  { id: 'bouncy', name: 'Federnd', stiffness: 190, damping: 9, mass: 1 },
  { id: 'stiff', name: 'Straff', stiffness: 320, damping: 34, mass: 1 },
];

export const PREVIEW_QUALITIES = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'Hoch' },
  { value: 'medium', label: 'Mittel' },
  { value: 'low', label: 'Niedrig' },
];

/** [min, max, Schritt] – gemeinsame Quelle für Validierung und Regler. */
export const LIMITS = {
  duration: [1, 60, 0.1],
  'card.margin': [0, 0.3, 0.005],
  'card.radius': [0, 80, 1],
  'card.perspective': [0, 1, 0.01],
  'card.gloss': [0, 1, 0.01],
  'card.float': [0, 1, 0.01],
  'shadow.elevation': [0, 160, 1],
  'shadow.softness': [0.3, 2.5, 0.05],
  'shadow.opacity': [0, 1, 0.01],
  'shadow.angle': [0, 360, 1],
  'background.speed': [0, 4, 0.05],
  'background.grain': [0, 1, 0.01],
  'background.mesh.blobs': [2, 10, 1],
  'background.mesh.scale': [0.5, 1.8, 0.05],
  'background.particles.count': [20, 260, 1],
  'background.particles.distance': [60, 400, 1],
  'background.particles.size': [0.4, 2.5, 0.05],
  'background.waves.layers': [2, 9, 1],
  'background.waves.amplitude': [0.2, 2.5, 0.05],
  'background.waves.frequency': [0.4, 2.5, 0.05],
  'background.gradient.angle': [0, 360, 1],
  'physics.stiffness': [10, 600, 1],
  'physics.damping': [2, 80, 0.5],
  'physics.mass': [0.2, 4, 0.05],
  'export.bitrate': [2, 60, 1],
  'export.watermark.opacity': [0.05, 1, 0.01],
  'export.watermark.size': [12, 80, 1],
};

export function createDefaultState() {
  const palette = PALETTES[0];
  const spring = SPRING_PRESETS[1];
  return {
    version: STATE_VERSION,
    format: '16:9',
    duration: 6,
    loop: true,
    keyframes: defaultKeyframes(),
    card: {
      margin: 0.1,
      radius: 26,
      border: true,
      perspective: 0.35,
      gloss: 0.3,
      float: 0,
      frame: { type: 'browser', theme: 'dark', url: 'app.mockup.studio/dashboard' },
    },
    shadow: { enabled: true, elevation: 64, softness: 1, opacity: 0.55, angle: 90, color: '#000000' },
    background: {
      type: 'mesh',
      paletteId: palette.id,
      palette: [...palette.colors],
      speed: 1,
      seamless: true,
      grain: 0.35,
      mesh: { blobs: 6, scale: 1 },
      particles: { count: 90, distance: 190, size: 1 },
      waves: { layers: 5, amplitude: 1, frequency: 1 },
      gradient: { angle: 135 },
    },
    physics: { preset: spring.id, stiffness: spring.stiffness, damping: spring.damping, mass: spring.mass },
    export: {
      resolution: '1080p',
      fps: 60,
      bitrate: 16,
      container: 'auto',
      watermark: { enabled: false, text: '@deinname', position: 'br', opacity: 0.7, size: 26, logo: false },
    },
  };
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

/**
 * Macht aus beliebigen (z. B. aus dem localStorage geladenen oder importierten) Daten
 * einen gültigen State: fehlende Felder werden ergänzt, Werte begrenzt, ungültige verworfen.
 */
export function sanitizeState(raw) {
  const defaults = createDefaultState();
  const s = raw && typeof raw === 'object' ? deepClone(raw) : {};
  mergeDefaults(s, defaults);
  s.version = STATE_VERSION;

  s.format = pick(s.format, Object.keys(FORMATS), defaults.format);
  s.loop = Boolean(s.loop);

  for (const [path, [lo, hi]] of Object.entries(LIMITS)) {
    const keys = path.split('.');
    const last = keys.pop();
    let obj = s;
    for (const key of keys) obj = obj[key];
    const v = Number(obj[last]);
    obj[last] = clamp(Number.isFinite(v) ? v : Number(getDefault(defaults, path)), lo, hi);
  }

  s.card.border = Boolean(s.card.border);
  s.card.frame.type = pick(s.card.frame.type, FRAME_TYPES.map((f) => f.value), 'browser');
  s.card.frame.theme = pick(s.card.frame.theme, FRAME_THEMES.map((f) => f.value), 'dark');
  s.card.frame.url = String(s.card.frame.url).slice(0, 120);

  s.shadow.enabled = Boolean(s.shadow.enabled);
  s.shadow.color = HEX.test(s.shadow.color) ? s.shadow.color : '#000000';

  const bg = s.background;
  bg.type = pick(bg.type, BACKGROUND_TYPES.map((b) => b.value), 'mesh');
  bg.seamless = Boolean(bg.seamless);
  const validPalette = Array.isArray(bg.palette) && bg.palette.length === 5 && bg.palette.every((c) => HEX.test(c));
  if (!validPalette) {
    bg.palette = [...defaults.background.palette];
    bg.paletteId = defaults.background.paletteId;
  }
  bg.paletteId = pick(bg.paletteId, [...PALETTES.map((p) => p.id), 'custom'], 'custom');

  s.physics.preset = pick(s.physics.preset, [...SPRING_PRESETS.map((p) => p.id), 'custom'], 'custom');

  const ex = s.export;
  ex.resolution = pick(ex.resolution, Object.keys(RESOLUTIONS), '1080p');
  ex.fps = pick(Number(ex.fps), FPS_OPTIONS, 60);
  ex.container = pick(ex.container, CONTAINER_OPTIONS.map((c) => c.value), 'auto');
  ex.watermark.enabled = Boolean(ex.watermark.enabled);
  ex.watermark.logo = Boolean(ex.watermark.logo);
  ex.watermark.position = pick(ex.watermark.position, WATERMARK_POSITIONS.map((p) => p.value), 'br');
  ex.watermark.text = String(ex.watermark.text).slice(0, 80);

  s.keyframes = sanitizeKeyframes(s.keyframes, s.duration, defaults.keyframes);
  return s;
}

function getDefault(defaults, path) {
  return path.split('.').reduce((o, k) => o?.[k], defaults);
}

export function sanitizeKeyframes(list, duration, fallback) {
  if (!Array.isArray(list) || list.length === 0) return deepClone(fallback);
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const t = clamp(Number(raw.t) || 0, 0, duration);
    const pose = {};
    for (const ch of CHANNELS) pose[ch] = Number.isFinite(Number(raw[ch])) ? Number(raw[ch]) : undefined;
    const id = typeof raw.id === 'string' && raw.id && !seen.has(raw.id) ? raw.id : undefined;
    const kf = makeKeyframe(t, pose, id);
    seen.add(kf.id);
    out.push(kf);
  }
  return out.length ? sortKeyframes(out) : deepClone(fallback);
}
