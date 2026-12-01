import { TAU, clamp, luminance } from '../core/math.js';
import { evaluatePose } from '../core/timeline.js';
import { springConstants } from '../core/spring.js';
import { makeCamera } from '../core/projection.js';
import { FORMATS } from '../config.js';
import { bakeCard, computeLayout } from './card.js';
import { bakeShadow, drawShadow, shadowKey } from './shadow.js';
import { drawProjectedTexture } from './projected-texture.js';
import { drawBackground } from './backgrounds/index.js';
import { drawWatermark } from './watermark.js';
import { createCanvas } from './draw-utils.js';

const TEX_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4];
const MAX_TEX_EDGE = 4096;
const DRAFT_SCALE = 0.8;
const RAPID_MS = 250;
const UPGRADE_DELAY_MS = 260;

const quantize = (v) => TEX_STEPS.find((s) => s >= v - 1e-6) ?? TEX_STEPS[TEX_STEPS.length - 1];

/**
 * Der Renderer ist (bis auf Caches) eine reine Funktion von Zustand und Zeit:
 * `draw(ctx, state, t, {scale})` zeichnet ein komplettes Bild in einen Canvas der Größe
 * (W·scale × H·scale). Vorschau und Export nutzen genau denselben Pfad.
 */
export function createRenderer() {
  let image = null;
  let tex = null;
  const texTarget = createCanvas(1, 1);
  let shadow = null;
  let shadowSig = '';
  let springSig = '';
  let spring = null;
  const bgCaches = {};

  let wantedKey = '';
  let wantFull = true;
  let lastKeyChange = -Infinity;
  let upgradeAt = 0;

  const stats = { triangles: 0, texQuality: 'none', texScale: 0, texW: 0, texH: 0, bakes: 0 };

  function getSpring(physics) {
    const sig = `${physics.stiffness}|${physics.damping}|${physics.mass}`;
    if (sig !== springSig) {
      spring = springConstants(physics);
      springSig = sig;
    }
    return spring;
  }

  function sizeOf(state) {
    const f = FORMATS[state.format] ?? FORMATS['16:9'];
    return { W: f.w, H: f.h };
  }

  function layoutOf(state) {
    const { W, H } = sizeOf(state);
    return computeLayout({
      imgW: image?.width ?? 1600,
      imgH: image?.height ?? 1000,
      frameType: state.card.frame.type,
      canvasW: W,
      canvasH: H,
      margin: state.card.margin,
    });
  }

  /** Ruhige Schwebebewegung; ganzzahlige Harmonische der Timeline-Dauer, damit sich der Loop schließt. */
  function floatOffset(state, t) {
    const f = state.card.float;
    if (!(f > 0)) return { y: 0, rot: 0, tiltX: 0, tiltY: 0 };
    const cycles = Math.max(1, Math.round(state.duration / 3.5));
    const ph = (TAU * cycles * t) / state.duration;
    return {
      y: 0.012 * f * Math.sin(ph + 0.4),
      rot: 0.5 * f * Math.sin(2 * ph + 0.9),
      tiltX: 2.4 * f * Math.sin(ph),
      tiltY: 3.2 * f * Math.sin(ph + 1.7),
    };
  }

  /** Pose aus den Keyframes (ohne Schwebebewegung) – das, was im Inspektor editiert wird. */
  function basePoseAt(state, t) {
    return evaluatePose(state.keyframes, t, getSpring(state.physics));
  }

  /** Pose, wie sie tatsächlich gerendert wird. */
  function poseAt(state, t) {
    const base = basePoseAt(state, t);
    const o = floatOffset(state, t);
    return { ...base, y: base.y + o.y, rot: base.rot + o.rot, tiltX: base.tiltX + o.tiltX, tiltY: base.tiltY + o.tiltY };
  }

  function cameraAt(state, t, scale = 1, layout = layoutOf(state)) {
    const { W, H } = sizeOf(state);
    return makeCamera({
      pose: poseAt(state, t),
      cardW: layout.cardW,
      cardH: layout.cardH,
      canvasW: W,
      canvasH: H,
      scale,
      perspective: state.card.perspective,
    });
  }

  function chooseTexScale(state, layout, scale) {
    const native = image ? image.width / layout.cardW : 1;
    const maxZoom = Math.max(1, ...state.keyframes.map((k) => k.zoom));
    const wanted = Math.min(native, maxZoom * Math.max(scale, 0.35) * 1.15);
    const cap = MAX_TEX_EDGE / Math.max(layout.cardW, layout.cardH);
    return Math.min(quantize(clamp(wanted, 0.5, 4)), Math.max(0.25, cap));
  }

  function textureKey(state, layout, ts) {
    const c = state.card;
    return [
      image?.id ?? 'none',
      layout.cardW.toFixed(1),
      layout.cardH.toFixed(1),
      c.radius,
      c.border ? 1 : 0,
      c.frame.type,
      c.frame.theme,
      c.frame.url,
      ts,
    ].join('|');
  }

  function bake(state, layout, ts, quality, key) {
    const draft = quality === 'draft';
    const source = draft ? image.proxy : image.source;
    const scale = draft ? Math.min(ts, DRAFT_SCALE) : ts;
    const baked = bakeCard({
      source,
      layout,
      radius: state.card.radius,
      border: state.card.border,
      frame: state.card.frame,
      texScale: scale,
      target: texTarget,
    });
    tex = { ...baked, key, quality, scale };
    stats.bakes++;
  }

  function ensureTexture(state, layout, scale, now, final) {
    const ts = chooseTexScale(state, layout, scale);
    const key = textureKey(state, layout, ts);
    if (key !== wantedKey) {
      wantFull = now - lastKeyChange >= RAPID_MS;
      lastKeyChange = now;
      wantedKey = key;
    }
    if (tex && tex.key === key && tex.quality === 'full') return tex;
    if (!final && !wantFull) {
      if (!(tex && tex.key === key && tex.quality === 'draft')) bake(state, layout, ts, 'draft', key);
      upgradeAt = now + UPGRADE_DELAY_MS;
      return tex;
    }
    bake(state, layout, ts, 'full', key);
    upgradeAt = 0;
    return tex;
  }

  function ensureShadow(state, layout) {
    const sig = shadowKey(layout, state.card.radius, state.shadow);
    if (sig !== shadowSig || !shadow) {
      shadow = bakeShadow(layout, state.card.radius, state.shadow, shadow);
      shadowSig = sig;
    }
    return shadow;
  }

  function drawGloss(ctx, camera, state, pose, layout) {
    const amount = state.card.gloss;
    if (!(amount > 0)) return;
    const pts = camera.outline(state.card.radius, 6);
    const [x0, y0] = camera.project(-layout.cardW / 2, -layout.cardH / 2);
    const [x1, y1] = camera.project(layout.cardW / 2, layout.cardH / 2);
    const shift = clamp((pose.tiltY * 0.9 - pose.tiltX * 0.5) / 45, -1, 1);
    const c = 0.5 + 0.38 * shift;
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    const stop = (o, a) => g.addColorStop(clamp(o, 0, 1), `rgba(255,255,255,${a})`);
    stop(0, 0);
    stop(c - 0.36, 0);
    stop(c - 0.04, 0.2 * amount);
    stop(c, 0.26 * amount);
    stop(c + 0.04, 0.12 * amount);
    stop(c + 0.36, 0);
    stop(1, 0);
    ctx.save();
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }

  function draw(ctx, state, t, { scale = 1, final = false, now = performance.now() } = {}) {
    const { W, H } = sizeOf(state);
    const layout = layoutOf(state);
    const pose = poseAt(state, t);
    const camera = makeCamera({
      pose,
      cardW: layout.cardW,
      cardH: layout.cardH,
      canvasW: W,
      canvasH: H,
      scale,
      perspective: state.card.perspective,
    });

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = 'transparent';
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackground(ctx, W, H, scale, state.background, t, state.duration, bgCaches);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    if (!image) return camera;

    if (state.shadow.enabled && state.shadow.opacity > 0 && state.shadow.elevation > 0) {
      drawShadow(ctx, camera, ensureShadow(state, layout), state.shadow.angle);
    }
    const texture = ensureTexture(state, layout, scale, now, final);
    stats.triangles = drawProjectedTexture(ctx, texture, camera, W * scale, H * scale);
    stats.texQuality = texture.quality;
    stats.texScale = texture.scale;
    stats.texW = texture.texW;
    stats.texH = texture.texH;
    drawGloss(ctx, camera, state, pose, layout);

    const wm = state.export.watermark;
    if (wm.enabled) {
      const ink = luminance(state.background.palette[1]) > 0.62 ? '#101114' : '#ffffff';
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawWatermark(ctx, W, H, wm, ink);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    return camera;
  }

  return {
    setImage(next) {
      image = next;
      tex = null;
      wantedKey = '';
      wantFull = true;
      upgradeAt = 0;
    },
    get image() { return image; },
    sizeOf,
    layoutOf,
    basePoseAt,
    poseAt,
    floatOffset,
    cameraAt,
    draw,
    /** true, wenn nach einer schnellen Änderung die scharfe Textur nachgeladen werden muss. */
    tick(now) {
      if (upgradeAt && now >= upgradeAt) {
        wantFull = true;
        upgradeAt = 0;
        return true;
      }
      return false;
    },
    stats,
  };
}
