export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (v, n) => ((v % n) + n) % n;
export const snap = (v, step) => Math.round(v / step) * step;

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Kleiner, schneller PRNG mit festem Seed (liefert Werte in [0, 1)). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

export function hexToRgb(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function withAlpha(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(lerp(A.r, B.r, t), lerp(A.g, B.g, t), lerp(A.b, B.b, t));
}

/** Relative Helligkeit 0..1 (sRGB-Näherung), um helle von dunklen Paletten zu unterscheiden. */
export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** h in Grad, s und l in 0..1. */
export function hslToHex(h, s, l) {
  const hh = wrap(h, 360);
  const k = (n) => (n + hh / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function hexToHsl(hex) {
  const { r, g, b } = hexToRgb(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  return { h: wrap(h * 60, 360), s, l };
}

/** 83.456 -> "1:23.46" */
export function formatTime(sec) {
  const cs = Math.round(Math.max(0, sec) * 100);
  const m = Math.floor(cs / 6000);
  const rest = (cs % 6000) / 100;
  return `${m}:${rest.toFixed(2).padStart(5, '0')}`;
}

const numberFormats = new Map();
/** Zahl im deutschen Format (Komma als Dezimaltrenner). */
export function fmt(v, digits = 0) {
  let f = numberFormats.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    numberFormats.set(digits, f);
  }
  return f.format(v);
}

/** Wert über einen Punkt-Pfad lesen: getPath(obj, 'a.b.c'). */
export function getPath(obj, path) {
  let cur = obj;
  for (const key of path.split('.')) {
    if (cur == null) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** Wert über einen Punkt-Pfad schreiben; fehlende Zwischenobjekte werden angelegt. */
export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  let cur = obj;
  for (const key of keys) {
    if (cur[key] == null || typeof cur[key] !== 'object') cur[key] = {};
    cur = cur[key];
  }
  cur[last] = value;
}

export function deepClone(v) {
  return v === undefined ? v : JSON.parse(JSON.stringify(v));
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Füllt fehlende Felder aus `defaults` auf, ohne gültige vorhandene Werte zu überschreiben.
 * Hat ein Feld einen anderen Typ als im Default (Objekt/Array/Skalar), wird es ersetzt.
 */
export function mergeDefaults(target, defaults) {
  for (const [key, def] of Object.entries(defaults)) {
    const cur = target[key];
    if (cur === undefined || cur === null) {
      target[key] = deepClone(def);
    } else if (isPlainObject(def)) {
      if (isPlainObject(cur)) mergeDefaults(cur, def);
      else target[key] = deepClone(def);
    } else if (Array.isArray(def) && !Array.isArray(cur)) {
      target[key] = deepClone(def);
    }
  }
  return target;
}
