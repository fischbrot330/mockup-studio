import { DEG } from './math.js';

/**
 * 2.5D-Kamera für die Karte (Screenshot inkl. Rahmen).
 *
 * Koordinaten:
 *  - lokal  (u, v): Karten-Koordinaten in Design-Pixeln bei Zoom 1, Ursprung in der Kartenmitte, y nach unten
 *  - Ebene  (px, py): Position nach der Perspektivprojektion, noch ohne Kamera
 *  - Screen (x, y): Pixel im Canvas-Backing-Store (Design-Pixel × scale)
 *
 * Die Karte wird um ihre Mitte gekippt (Rx·Ry), perspektivisch projiziert, anschließend
 * wird der Fokuspunkt in die Canvas-Mitte verschoben und per Zoom und Roll (2D-Rotation) transformiert.
 */

export function perspectiveDistance(cardW, cardH, perspective) {
  return Math.max(cardW, cardH) / (0.12 + 0.88 * perspective);
}

export function makeCamera({ pose, cardW, cardH, canvasW, canvasH, scale = 1, perspective = 0.35 }) {
  const a = pose.tiltX * DEG;
  const b = pose.tiltY * DEG;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  // Erste zwei Spalten von R = Rx·Ry (die Karte liegt in z = 0, r01 ist immer 0)
  const r00 = cb, r10 = sa * sb, r11 = ca, r20 = -ca * sb, r21 = sa;
  const d = perspectiveDistance(cardW, cardH, perspective);
  const zmax = (Math.abs(r20) * cardW) / 2 + (Math.abs(r21) * cardH) / 2;

  const plane = (u, v) => {
    const w = Math.max(0.05, 1 - (r20 * u + r21 * v) / d);
    return [(r00 * u) / w, (r10 * u + r11 * v) / w, w];
  };

  const unplane = (px, py) => {
    const A = r00 + (px * r20) / d, B = (px * r21) / d;
    const C = r10 + (py * r20) / d, D = r11 + (py * r21) / d;
    const det = A * D - B * C;
    return [(px * D - B * py) / det, (A * py - C * px) / det];
  };

  const fu = (pose.x - 0.5) * cardW;
  const fv = (pose.y - 0.5) * cardH;
  const [fx, fy] = plane(fu, fv);
  const k = pose.zoom * scale;
  const rc = Math.cos(pose.rot * DEG);
  const rs = Math.sin(pose.rot * DEG);
  const cx = (canvasW * scale) / 2;
  const cy = (canvasH * scale) / 2;

  const toScreen = (px, py) => {
    const dx = px - fx, dy = py - fy;
    return [cx + k * (rc * dx - rs * dy), cy + k * (rs * dx + rc * dy)];
  };
  // Versatz in der Ebene relativ zum Fokuspunkt (Umkehrung von Zoom und Roll)
  const offset = (x, y) => {
    const sx = (x - cx) / k, sy = (y - cy) / k;
    return [rc * sx + rs * sy, -rs * sx + rc * sy];
  };

  const project = (u, v) => {
    const [px, py] = plane(u, v);
    return toScreen(px, py);
  };

  const unproject = (x, y) => {
    const [ox, oy] = offset(x, y);
    return unplane(ox + fx, oy + fy);
  };

  /** Homogener Skalierungsfaktor w an einem lokalen Punkt (für die Gitter-Verfeinerung). */
  const weight = (u, v) => plane(u, v)[2];

  /**
   * Affine Abbildung lokal -> Screen für Schatten-Ebenen, die hinter der Karte liegen.
   * `elevation` = Abstand zur Wand, `light` = seitlicher Versatz pro Tiefeneinheit.
   * Rückgabe im Format von ctx.setTransform(a, b, c, d, e, f).
   */
  const shadowMatrix = (elevation, light, kappa = 0.3) => {
    const sc = 1 / (1 + elevation / d);
    const [lx, ly] = light;
    const t0 = elevation + kappa * zmax;
    const pxu = sc * (r00 + lx * kappa * r20), pxv = sc * lx * kappa * r21, px0 = sc * lx * t0;
    const pyu = sc * (r10 + ly * kappa * r20), pyv = sc * (r11 + ly * kappa * r21), py0 = sc * ly * t0;
    return [
      k * (rc * pxu - rs * pyu),
      k * (rs * pxu + rc * pyu),
      k * (rc * pxv - rs * pyv),
      k * (rs * pxv + rc * pyv),
      cx + k * (rc * (px0 - fx) - rs * (py0 - fy)),
      cy + k * (rs * (px0 - fx) + rc * (py0 - fy)),
    ];
  };

  /** Umriss der Karte (abgerundetes Rechteck) als Polygon in Screen-Koordinaten. */
  const outline = (radius, seg = 6) => {
    const hw = cardW / 2, hh = cardH / 2;
    const r = Math.max(0, Math.min(radius, hw, hh));
    const corners = [
      [hw - r, -hh + r, -90],
      [hw - r, hh - r, 0],
      [-hw + r, hh - r, 90],
      [-hw + r, -hh + r, 180],
    ];
    const pts = [];
    for (const [ccx, ccy, a0] of corners) {
      for (let i = 0; i <= seg; i++) {
        const ang = (a0 + (90 * i) / seg) * DEG;
        pts.push(project(ccx + r * Math.cos(ang), ccy + r * Math.sin(ang)));
      }
    }
    return pts;
  };

  return {
    project, unproject, plane, unplane, offset, weight, shadowMatrix, outline,
    zoom: k, center: [cx, cy], distance: d, zmax,
  };
}

/**
 * Neuer Fokuspunkt (x, y in Karten-Anteilen), sodass der lokale Punkt `local`
 * unter der Screen-Position `screen` liegt. Basis für Ziehen und Zoomen zur Maus.
 */
export function focusForAnchor(camera, local, screen, cardW, cardH) {
  const [px, py] = camera.plane(local[0], local[1]);
  const [ox, oy] = camera.offset(screen[0], screen[1]);
  const [fu, fv] = camera.unplane(px - ox, py - oy);
  return { x: fu / cardW + 0.5, y: fv / cardH + 0.5 };
}
