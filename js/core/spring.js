/**
 * Gedämpfte Feder als geschlossene Sprungantwort.
 *
 * Gleichung: m·x'' + c·x' + k·(x − Ziel) = 0 mit x(0) = 0, x'(0) = 0 und Ziel = 1.
 * Weil das System linear ist, lassen sich mehrere Sprünge (Keyframes) einfach
 * addieren. Dadurch ist die Animation zustandslos: Jede Zeit t kann direkt
 * berechnet werden (Scrubbing, Export und Vorschau liefern identische Bilder).
 */

export function springConstants({ stiffness = 120, damping = 16, mass = 1 } = {}) {
  const k = Math.max(1e-3, stiffness);
  const m = Math.max(1e-3, mass);
  const c = Math.max(0, damping);
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const sc = { w0, zeta, kind: 'under', wd: 0, A: 0, r1: 0, r2: 0, lead: 0 };

  if (zeta < 1 - 1e-6) {
    sc.kind = 'under';
    sc.wd = w0 * Math.sqrt(1 - zeta * zeta);
    sc.A = zeta / Math.sqrt(1 - zeta * zeta);
  } else if (zeta <= 1 + 1e-6) {
    sc.kind = 'critical';
  } else {
    sc.kind = 'over';
    const s = Math.sqrt(zeta * zeta - 1);
    sc.r1 = -w0 * (zeta - s);
    sc.r2 = -w0 * (zeta + s);
  }
  sc.lead = arrivalLead(sc);
  return sc;
}

/** Sprungantwort s(τ) – 0 für τ ≤ 0, strebt gegen 1. */
export function stepResponse(tau, sc) {
  if (tau <= 0) return 0;
  if (sc.kind === 'under') {
    const e = Math.exp(-sc.zeta * sc.w0 * tau);
    return 1 - e * (Math.cos(sc.wd * tau) + sc.A * Math.sin(sc.wd * tau));
  }
  if (sc.kind === 'critical') {
    const e = Math.exp(-sc.w0 * tau);
    return 1 - e * (1 + sc.w0 * tau);
  }
  return 1 - (sc.r2 * Math.exp(sc.r1 * tau) - sc.r1 * Math.exp(sc.r2 * tau)) / (sc.r2 - sc.r1);
}

function timeToReach(sc, target) {
  let hi = 1 / sc.w0;
  while (stepResponse(hi, sc) < target && hi < 1e4) hi *= 2;
  let lo = 0;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (stepResponse(mid, sc) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * Vorlaufzeit: So lange vor dem Keyframe-Zeitpunkt beginnt die Feder zu laufen,
 * damit das Ziel genau zum Keyframe-Zeitpunkt erreicht ist (Ankunfts-Semantik).
 * Unterdämpft: erster Durchgang durch das Ziel. Sonst: 98 % des Wegs.
 */
export function arrivalLead(sc) {
  if (sc.kind === 'under') return (Math.PI - Math.acos(sc.zeta)) / sc.wd;
  return timeToReach(sc, 0.98);
}

/** Zeit, nach der die Abweichung dauerhaft unter `eps` liegt. */
export function settleTime(sc, eps = 0.01) {
  if (sc.kind === 'under') {
    const arg = 1 / (eps * Math.sqrt(1 - sc.zeta * sc.zeta));
    return arg <= 1 ? 0 : Math.log(arg) / (sc.zeta * sc.w0);
  }
  return timeToReach(sc, 1 - eps);
}

/** Maximales Überschwingen als Anteil (0.035 = 3,5 %). */
export function overshoot(sc) {
  if (sc.kind !== 'under') return 0;
  return Math.exp((-Math.PI * sc.zeta) / Math.sqrt(1 - sc.zeta * sc.zeta));
}

/** Abtastwerte der Sprungantwort für Diagramme. */
export function sampleStep(sc, duration, n = 96) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = stepResponse((i / (n - 1)) * duration, sc);
  return out;
}
