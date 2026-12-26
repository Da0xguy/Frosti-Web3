/**
 * Hand-inked character art for the 2D games, drawn to match the Lofi crew artwork:
 * bold ink outlines, hard cel shadows on the back side, shaggy fur and expressive faces.
 *
 * Everything is drawn facing right (+X) in rig space, with the feet resting on y = 0.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface Limb {
  a: Pt;
  b: Pt;
  c: Pt;
}

export type Mood = 'chill' | 'effort' | 'hurt' | 'happy' | 'ko';

export type HeroSpecies =
  | 'yeti'
  | 'walrus'
  | 'squid'
  | 'droplet'
  | 'shell'
  | 'whale'
  | 'fish'
  | 'robot';

export interface CharacterRig {
  hip: Pt;
  shoulder: Pt;
  neck: Pt;
  head: Pt;
  lean: number;
  headTilt: number;
  /** Far limbs, drawn behind the body. */
  backArm: Limb;
  backLeg: Limb;
  /** Near limbs, drawn in front of the body. */
  frontArm: Limb;
  frontLeg: Limb;
  time: number;
  mood: Mood;
  /** Springy drag on loose parts: -1 = streaming backwards, +1 = thrown forwards. */
  sway: number;
  /** Vertical drag on loose parts: -1 = floating up (falling), +1 = pressed down. */
  lift: number;
  facing: number;
  idle: boolean;
  fists: boolean;
  flash: boolean;
}

export interface HeroLook {
  species: HeroSpecies;
  variant?: 'street' | 'neon' | 'ronin';
  fur: string;
  furShadow: string;
  skin: string;
  accent: string;
  secondary: string;
  outfitId: string;
  outfitColor: string;
  hatId: string;
  scarfId: string;
  scarfColor: string;
}

export interface FoeLook {
  kind: 'bean' | 'imposter';
  body: string;
  accent: string;
  boss: boolean;
}

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const INK = '#0a1020';

let flashing = false;

/* ------------------------------------------------------------------ */
/* Colour + math helpers                                               */
/* ------------------------------------------------------------------ */

function parseHex(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [148, 163, 184];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const p = parseHex(a);
  const q = parseHex(b);
  const ch = p.map((v, i) => Math.round(v + (q[i] - v) * t));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const lighten = (c: string, t: number) => mixHex(c, '#ffffff', t);
const darken = (c: string, t: number) => mixHex(c, '#0b1430', t);
const tint = (c: string) => (flashing ? mixHex(c, '#ffffff', 0.8) : c);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const noise = (i: number, seed: number) => {
  const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

function blinkAmount(t: number, seed = 0): number {
  const p = (t + seed) % 3.9;
  if (p < 0.16) return Math.sin((p / 0.16) * Math.PI);
  // Occasional double blink
  if (p > 0.26 && p < 0.38 && Math.floor((t + seed) / 3.9) % 3 === 0) {
    return Math.sin(((p - 0.26) / 0.12) * Math.PI);
  }
  return 0;
}

/** Eyes glance around on idle and look ahead while moving. */
function gaze(rig: CharacterRig): Pt {
  if (!rig.idle) return { x: 0.9, y: rig.lift * -0.5 };
  const beat = Math.floor(rig.time / 1.7);
  return { x: (noise(beat, 3) - 0.35) * 1.8, y: (noise(beat, 7) - 0.5) * 0.9 };
}

/* ------------------------------------------------------------------ */
/* Ink + shape toolkit                                                 */
/* ------------------------------------------------------------------ */

function limbPoints(l: Limb, n: number, weight = 2.1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const wa = u * u;
    const wb = 2 * weight * t * u;
    const wc = t * t;
    const d = wa + wb + wc;
    out.push({
      x: (l.a.x * wa + l.b.x * wb + l.c.x * wc) / d,
      y: (l.a.y * wa + l.b.y * wb + l.c.y * wc) / d,
    });
  }
  return out;
}

interface Tube {
  pts: Pt[];
  width: (t: number) => number;
  fur: number;
  seed: number;
}

function tubePoint(tube: Tube, i: number, off: number): Pt {
  const last = tube.pts.length - 1;
  const k = clamp(i, 0, last);
  const i0 = Math.min(last - 1, Math.floor(k));
  const f = k - i0;
  const p = tube.pts[i0];
  const q = tube.pts[i0 + 1];
  const prev = tube.pts[Math.max(0, i0 - 1)];
  const next = tube.pts[Math.min(last, i0 + 2)];
  const dx = lerp(q.x - prev.x, next.x - p.x, f);
  const dy = lerp(q.y - prev.y, next.y - p.y, f);
  const len = Math.hypot(dx, dy) || 1;
  // +off lands on the back (shadow) side for anything hanging downwards
  return { x: lerp(p.x, q.x, f) - (dy / len) * off, y: lerp(p.y, q.y, f) + (dx / len) * off };
}

function tubePath(tube: Tube): Path2D {
  const { pts, width, fur, seed } = tube;
  const n = pts.length - 1;
  const path = new Path2D();
  const w = (i: number) => width(i / n);
  const s = tubePoint(tube, 0, w(0));
  path.moveTo(s.x, s.y);

  const side = (from: number, dir: 1 | -1, sign: 1 | -1) => {
    for (let k = 0; k < n; k++) {
      const lo = dir === 1 ? from + k : from - k - 1;
      const end = dir === 1 ? lo + 1 : lo;
      const e = tubePoint(tube, end, sign * w(end));
      if (fur > 0) {
        const len = fur * (0.65 + noise(lo, seed + sign) * 0.7);
        const tip = tubePoint(tube, lo + 0.92, sign * (w(lo + 0.92) + len));
        const ctl = tubePoint(tube, lo + 0.4, sign * (w(lo + 0.4) + len * 0.75));
        if (dir === 1) {
          path.quadraticCurveTo(ctl.x, ctl.y, tip.x, tip.y);
          path.lineTo(e.x, e.y);
        } else {
          path.lineTo(tip.x, tip.y);
          path.quadraticCurveTo(ctl.x, ctl.y, e.x, e.y);
        }
      } else {
        path.lineTo(e.x, e.y);
      }
    }
  };

  side(0, 1, 1);
  // End cap
  const a = pts[n - 1];
  const b = pts[n];
  const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const tx = (b.x - a.x) / tl;
  const ty = (b.y - a.y) / tl;
  const we = w(n);
  if (fur > 0) {
    const teeth = 4;
    for (let k = 0; k < teeth; k++) {
      const oTip = lerp(we, -we, (k + 0.5) / teeth);
      const oEnd = lerp(we, -we, (k + 1) / teeth);
      const reach = fur * (1.1 + noise(k, seed + 9) * 0.7);
      path.lineTo(b.x - ty * oTip + tx * reach, b.y + tx * oTip + ty * reach);
      path.lineTo(b.x - ty * oEnd, b.y + tx * oEnd);
    }
  } else {
    const e = tubePoint(tube, n, -we);
    path.bezierCurveTo(
      b.x - ty * we + tx * we * 1.25,
      b.y + tx * we + ty * we * 1.25,
      b.x + ty * we + tx * we * 1.25,
      b.y - tx * we + ty * we * 1.25,
      e.x,
      e.y
    );
  }
  side(n, -1, -1);
  // Start cap
  const c = pts[0];
  const d = pts[1];
  const sl = Math.hypot(d.x - c.x, d.y - c.y) || 1;
  const sx = (d.x - c.x) / sl;
  const sy = (d.y - c.y) / sl;
  const w0 = w(0);
  path.bezierCurveTo(
    c.x + sy * w0 - sx * w0 * 1.2,
    c.y - sx * w0 - sy * w0 * 1.2,
    c.x - sy * w0 - sx * w0 * 1.2,
    c.y + sx * w0 - sy * w0 * 1.2,
    s.x,
    s.y
  );
  path.closePath();
  return path;
}

function ink(ctx: Ctx, path: Path2D, width = 2.1, color = INK): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width * 2;
  ctx.lineJoin = 'round';
  ctx.stroke(path);
}

interface TubeStyle {
  base: string;
  shadow: string;
  gloss?: number;
  strands?: boolean;
  bands?: { color: string; from: number; to: number }[];
}

function fillTube(ctx: Ctx, tube: Tube, path: Path2D, style: TubeStyle): void {
  const n = tube.pts.length - 1;
  ctx.save();
  ctx.fillStyle = tint(style.base);
  ctx.fill(path);
  ctx.clip(path);

  const traceOffset = (off: (i: number) => number) => {
    for (let i = 0; i <= n; i++) {
      const p = tubePoint(tube, i, off(i));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
      if (tube.fur > 0 && i < n) {
        const j = tubePoint(tube, i + 0.85, off(i + 0.85) - tube.fur * 0.9);
        ctx.lineTo(j.x, j.y);
      }
    }
  };

  if (style.bands) {
    for (const band of style.bands) {
      ctx.strokeStyle = tint(band.color);
      ctx.lineWidth = 60;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      const p = tubePoint(tube, band.from * n, 0);
      const q = tubePoint(tube, band.to * n, 0);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }

  // Hard cel shadow down the back edge
  ctx.fillStyle = tint(style.shadow);
  const alpha = ctx.globalAlpha;
  if (style.bands) ctx.globalAlpha = alpha * 0.45;
  ctx.beginPath();
  traceOffset((i) => tube.width(clamp(i / n, 0, 1)) * 0.22);
  for (let i = n; i >= 0; i--) {
    const p = tubePoint(tube, i, 40);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha;

  // Soft core shadow gives the flat cel shape some volume
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(11, 20, 48, 0.14)';
  ctx.lineWidth = tube.width(0.5) * 0.7;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = tubePoint(tube, i, tube.width(i / n) * 0.95);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  if (style.strands) {
    ctx.strokeStyle = tint(darken(style.base, 0.26));
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const i = noise(k, tube.seed + 21) * (n - 0.7);
      const o = lerp(-0.8, 0.1, noise(k, tube.seed + 33)) * tube.width(i / n);
      const p = tubePoint(tube, i, o);
      const q = tubePoint(tube, i + 0.55, o * 1.12);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }

  if (style.gloss) {
    ctx.strokeStyle = `rgba(255,255,255,${style.gloss})`;
    ctx.lineWidth = Math.max(1.4, tube.width(0.4) * 0.26);
    ctx.beginPath();
    for (let i = n * 0.12; i <= n * 0.72; i += 0.5) {
      const p = tubePoint(tube, i, -tube.width(i / n) * 0.55);
      if (i === n * 0.12) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function limbTube(l: Limb, w0: number, w1: number, w2: number, fur: number, seed: number): Tube {
  return {
    pts: limbPoints(l, fur > 0 ? 6 : 10),
    width: (t) => (t < 0.5 ? lerp(w0, w1, t * 2) : lerp(w1, w2, t * 2 - 1)),
    fur,
    seed,
  };
}

function drawLimb(ctx: Ctx, tube: Tube, style: TubeStyle): void {
  const path = tubePath(tube);
  ink(ctx, path);
  fillTube(ctx, tube, path, style);
}

/** Torso as a tube from collar to crotch; `belly` pushes the middle forwards. */
function torsoTube(rig: CharacterRig, w: number[], fur: number, belly = 0, drop = 5): Tube {
  const { shoulder: s, hip: h } = rig;
  const breath = 1 + Math.sin(rig.time * 2.6) * 0.022;
  const mid = { x: (s.x + h.x) / 2 + belly * Math.cos(rig.lean), y: (s.y + h.y) / 2 + belly * Math.sin(rig.lean) };
  const bottom = { x: h.x - Math.sin(rig.lean) * drop, y: h.y + Math.cos(rig.lean) * drop };
  return {
    pts: limbPoints({ a: { x: s.x, y: s.y + 1 }, b: mid, c: bottom }, fur > 0 ? 6 : 10, 1),
    width: (t) => {
      const k = clamp(t, 0, 1) * (w.length - 1);
      const i = Math.min(w.length - 2, Math.floor(k));
      return lerp(w[i], w[i + 1], k - i) * (t < 0.75 ? breath : 1);
    },
    fur,
    seed: 5,
  };
}

/** Closed furry silhouette; tufts sweep with `sway`. */
function furBlob(rx: number, ry: number, n: number, len: number, seed: number, sway: number): Path2D {
  const path = new Path2D();
  const at = (a: number, r: number, drag = 0): Pt => ({
    x: Math.cos(a) * (rx + r) + drag * sway * 4,
    y: Math.sin(a) * (ry + r) + Math.abs(drag) * 0.6,
  });
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU + Math.PI / 2;
    if (i === 0) {
      const p = at(a, 0);
      path.moveTo(p.x, p.y);
      continue;
    }
    const a0 = ((i - 1) / n) * TAU + Math.PI / 2;
    const step = TAU / n;
    const l = len * (0.6 + noise(i % n, seed) * 0.8);
    // Tufts point down on both sides of the head
    const down = Math.sin(a0) < 0.98 && a0 < Math.PI * 1.5 ? 0.12 : 0.88;
    const tip = at(a0 + step * down, l, 1);
    const end = at(a, 0);
    const ctl = at(a0 + step * (1 - down) * 0.7 + step * 0.15, l * 0.7, 0.4);
    if (down > 0.5) {
      path.quadraticCurveTo(ctl.x, ctl.y, tip.x, tip.y);
      path.lineTo(end.x, end.y);
    } else {
      path.lineTo(tip.x, tip.y);
      path.quadraticCurveTo(ctl.x, ctl.y, end.x, end.y);
    }
  }
  path.closePath();
  return path;
}

function shape(build: (p: Path2D) => void): Path2D {
  const p = new Path2D();
  build(p);
  p.closePath();
  return p;
}

const ellipsePath = (x: number, y: number, rx: number, ry: number, rot = 0) =>
  shape((p) => p.ellipse(x, y, rx, ry, rot, 0, TAU));

/** Ink + fill + clipped cel shadow offset towards the back. */
function solid(
  ctx: Ctx,
  path: Path2D,
  base: string | CanvasGradient,
  shadow?: { color: string; dx: number; dy: number },
  inkWidth = 2.1
): void {
  if (inkWidth > 0) ink(ctx, path, inkWidth);
  ctx.save();
  ctx.clip(path);
  if (shadow) {
    ctx.fillStyle = tint(shadow.color);
    ctx.fill(path);
    ctx.translate(shadow.dx, shadow.dy);
  }
  ctx.fillStyle = typeof base === 'string' ? tint(base) : base;
  ctx.fill(path);
  ctx.restore();
}

function line(ctx: Ctx, pts: number[], width: number, color = INK): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 6) ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* Faces, hands and feet                                               */
/* ------------------------------------------------------------------ */

interface EyeOpts {
  lid?: number;
  look: Pt;
  blink: number;
  lidColor: string;
  mood: Mood;
  iris?: string;
  pupil?: number;
}

function drawEye(ctx: Ctx, x: number, y: number, rx: number, ry: number, o: EyeOpts): void {
  if (o.mood === 'ko') {
    line(ctx, [x - rx * 0.6, y - ry * 0.6, x + rx * 0.6, y + ry * 0.6], 1.9);
    line(ctx, [x + rx * 0.6, y - ry * 0.6, x - rx * 0.6, y + ry * 0.6], 1.9);
    return;
  }
  if (o.mood === 'happy') {
    line(ctx, [x - rx, y + 1, x, y - ry * 1.5, x + rx, y + 1], 2.1);
    return;
  }
  if (o.mood === 'hurt') {
    line(ctx, [x - rx * 0.8, y - ry * 0.7, x + rx * 0.7, y], 2);
    line(ctx, [x + rx * 0.7, y, x - rx * 0.8, y + ry * 0.7], 2);
    return;
  }
  const globe = ellipsePath(x, y, rx, ry);
  ink(ctx, globe, 0.8);
  ctx.save();
  ctx.clip(globe);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  ctx.fillStyle = 'rgba(30, 58, 110, 0.18)';
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 0.75);

  const pr = (o.pupil ?? 0.62) * Math.min(rx, ry);
  const px = x + clamp(o.look.x, -1, 1) * (rx - pr) * 0.75;
  const py = y + 0.4 + o.look.y * (ry - pr) * 0.7;
  if (o.iris) {
    ctx.fillStyle = o.iris;
    ctx.beginPath();
    ctx.arc(px, py, pr * 1.3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#070b16';
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px + pr * 0.36, py - pr * 0.4, pr * 0.34, 0, TAU);
  ctx.arc(px - pr * 0.38, py + pr * 0.38, pr * 0.17, 0, TAU);
  ctx.fill();

  const lid = Math.max(o.mood === 'effort' ? 0.3 : o.lid ?? 0, o.blink);
  if (lid > 0.02) {
    const ly = y - ry + lid * ry * 2;
    const slant = o.mood === 'effort' ? ry * 0.45 : 0;
    ctx.fillStyle = tint(o.lidColor);
    ctx.beginPath();
    ctx.moveTo(x - rx - 1, y - ry - 1);
    ctx.lineTo(x + rx + 1, y - ry - 1);
    ctx.lineTo(x + rx + 1, ly + slant);
    ctx.quadraticCurveTo(x, ly + ry * 0.18, x - rx - 1, ly - slant * 0.4);
    ctx.closePath();
    ctx.fill();
    line(ctx, [x - rx - 1, ly - slant * 0.4, x, ly + ry * 0.18, x + rx + 1, ly + slant], 1.7);
  }
  ctx.restore();
}

function drawMouth(ctx: Ctx, x: number, y: number, w: number, mood: Mood, t: number): void {
  if (mood === 'happy' || mood === 'hurt' || mood === 'ko') {
    const h = mood === 'happy' ? w * 0.72 : w * 0.5;
    const m =
      mood === 'happy'
        ? shape((p) => {
            p.moveTo(x - w, y - 1);
            p.quadraticCurveTo(x, y + 1.5, x + w, y - 1);
            p.bezierCurveTo(x + w * 0.8, y + h * 1.5, x - w * 0.8, y + h * 1.5, x - w, y - 1);
          })
        : ellipsePath(x, y + 1.5, w * 0.5, h + Math.sin(t * 22) * 0.4);
    ink(ctx, m, 1);
    ctx.save();
    ctx.clip(m);
    ctx.fillStyle = '#5b1029';
    ctx.fill(m);
    ctx.fillStyle = '#ff7d92';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 1.25, w * 0.62, h * 0.55, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (mood === 'effort') {
    const m = shape((p) => p.roundRect(x - w * 0.8, y - 1.6, w * 1.6, 4.4, 2));
    ink(ctx, m, 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fill(m);
    for (let i = -1; i <= 1; i++) line(ctx, [x + i * w * 0.4, y - 1.4, x + i * w * 0.4, y + 2.6], 0.8);
  } else {
    line(ctx, [x - w, y, x, y + w * 0.62, x + w, y - 0.5], 1.9);
  }
}

function drawHand(ctx: Ctx, l: Limb, color: string, r: number, fist: boolean): void {
  const ang = Math.atan2(l.c.y - l.b.y, l.c.x - l.b.x);
  ctx.save();
  ctx.translate(l.c.x, l.c.y);
  ctx.rotate(ang);
  const dark = darken(color, 0.28);
  if (fist) {
    solid(ctx, ellipsePath(r * 0.85, 0, r * 1.12, r), color, { color: dark, dx: 1.1, dy: -1.3 }, 1.7);
    for (let i = 0; i < 3; i++) {
      const fy = (i - 1) * r * 0.55;
      line(ctx, [r * 1.25, fy, r * 1.85, fy], 1.1);
    }
    line(ctx, [r * 0.3, -r * 0.5, r * 0.95, -r * 0.95, r * 1.35, -r * 0.35], 1.3);
  } else {
    const fingers = new Path2D();
    for (let i = 0; i < 3; i++) {
      const fa = (i - 1) * 0.34;
      fingers.addPath(
        ellipsePath(r * 1.05 + Math.cos(fa) * r * 0.85, Math.sin(fa) * r * 1.7, r * 0.82, r * 0.36, fa)
      );
    }
    fingers.addPath(ellipsePath(r * 0.75, -r * 0.95, r * 0.62, r * 0.36, -0.75));
    ink(ctx, fingers, 1.5);
    const palm = ellipsePath(r * 0.7, 0, r * 0.95, r * 0.86);
    ink(ctx, palm, 1.7);
    ctx.fillStyle = tint(color);
    ctx.fill(fingers);
    solid(ctx, palm, color, { color: dark, dx: 1, dy: -1 }, 0);
  }
  ctx.restore();
}

/** Ankle roll: flat on the ground, toes trailing in the air. */
function footAngle(l: Limb): number {
  const shin = Math.atan2(l.c.x - l.b.x, l.c.y - l.b.y);
  const planted = clamp((l.c.y + 11) / 5, 0, 1);
  return clamp(-shin * 0.85, -0.45, 1.15) * (1 - planted);
}

function drawBareFoot(ctx: Ctx, l: Limb, color: string, size = 1): void {
  ctx.save();
  ctx.translate(l.c.x, l.c.y);
  ctx.rotate(footAngle(l));
  ctx.scale(size, size);
  const foot = shape((p) => {
    p.moveTo(-6, -5);
    p.bezierCurveTo(-9.5, 0, -8.5, 5.6, -4, 5.6);
    p.lineTo(12, 5.6);
    p.bezierCurveTo(17.5, 5.4, 17, 0.4, 13, -0.6);
    p.quadraticCurveTo(7.5, -1.8, 5.5, -6);
  });
  solid(ctx, foot, color, { color: darken(color, 0.3), dx: 1.4, dy: -1.6 }, 1.8);
  for (let i = 0; i < 3; i++) {
    const tx = 8 + i * 2.9;
    line(ctx, [tx, 5.2, tx + 0.9, 3, tx - 0.2, 1.6], 1.2);
  }
  ctx.restore();
}

function drawPaddleFoot(ctx: Ctx, l: Limb, color: string, webs = 2): void {
  ctx.save();
  ctx.translate(l.c.x, l.c.y);
  ctx.rotate(footAngle(l));
  const foot = shape((p) => {
    p.moveTo(-6, -4);
    p.bezierCurveTo(-9, 1, -8, 5.6, -4, 5.6);
    p.lineTo(15, 5.6);
    p.bezierCurveTo(20, 4.6, 17, 0, 12, -1);
    p.quadraticCurveTo(6, -2.4, 5, -5);
  });
  solid(ctx, foot, color, { color: darken(color, 0.3), dx: 1.4, dy: -1.6 }, 1.8);
  for (let i = 0; i < webs; i++) line(ctx, [8 + i * 4, 4.8, 9.5 + i * 3.2, 1.8], 1.1);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Clothing                                                            */
/* ------------------------------------------------------------------ */

/** Runs `draw` in torso space: origin at the hip, -Y towards the collar. */
function inTorso(ctx: Ctx, rig: CharacterRig, draw: () => void): void {
  ctx.save();
  ctx.translate(rig.hip.x, rig.hip.y);
  ctx.rotate(rig.lean);
  draw();
  ctx.restore();
}

/** Keeps lettering readable when the character faces left. */
function drawPrint(ctx: Ctx, rig: CharacterRig, text: string, x: number, y: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rig.facing < 0 ? -1 : 1, 1);
  ctx.font = `900 ${size}px Oxanium, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = tint(color);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function suiDrop(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.fillStyle = tint(color);
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.25);
  ctx.bezierCurveTo(x + s * 1.15, y, x + s * 0.95, y + s, x, y + s);
  ctx.bezierCurveTo(x - s * 0.95, y + s, x - s * 1.15, y, x, y - s * 1.25);
  ctx.fill();
}

function drawOutfit(ctx: Ctx, rig: CharacterRig, look: HeroLook, widths: number[]): void {
  const id = look.outfitId;
  if (!id || id === 'outfit_none') return;
  const full = torsoTube(rig, widths.map((w) => w + 0.8), 0, 0, 3);
  const cloth: Tube = { ...full, pts: full.pts.slice(0, 10) };
  const base = look.outfitColor;
  const path = tubePath(cloth);
  ink(ctx, path);
  fillTube(ctx, cloth, path, { base, shadow: darken(base, 0.34), gloss: 0.16 });

  ctx.save();
  ctx.clip(path);
  inTorso(ctx, rig, () => {
    if (id === 'outfit_hoodie') {
      // The crew's blue LOFI jersey with the Sui drop
      ctx.fillStyle = 'rgba(9, 20, 48, 0.35)';
      ctx.fillRect(-22, -4, 44, 3);
      drawPrint(ctx, rig, 'LOFI', 3, -20, 8.2, '#f8fafc');
      suiDrop(ctx, 3, -10.5, 5.2, '#f8fafc');
      suiDrop(ctx, 3, -9.6, 2.6, base);
    } else if (id === 'outfit_parka') {
      ctx.fillStyle = tint('#fff7ed');
      ctx.fillRect(-22, -4, 44, 5);
      line(ctx, [4, -34, 4, 2], 2, '#fbbf24');
      line(ctx, [-12, -20, 16, -20], 1.2, 'rgba(10,16,32,0.4)');
      line(ctx, [-12, -11, 16, -11], 1.2, 'rgba(10,16,32,0.4)');
    } else if (id === 'outfit_jersey') {
      ctx.fillStyle = tint('#f8fafc');
      ctx.fillRect(-22, -21, 44, 6);
      ctx.fillStyle = tint(look.accent);
      ctx.fillRect(-22, -14, 44, 2.6);
      drawPrint(ctx, rig, '01', 3, -23.5, 7.5, '#f8fafc');
    } else if (id === 'outfit_cyber') {
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.roundRect(-8, -29, 22, 19, 4);
      ctx.fill();
      const pulse = 0.6 + Math.sin(rig.time * 4) * 0.4;
      ctx.fillStyle = tint(look.accent);
      ctx.beginPath();
      ctx.arc(3, -19.5, 4 + pulse * 0.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(3, -19.5, 1.7, 0, TAU);
      ctx.fill();
    } else if (id === 'outfit_astronaut') {
      ctx.fillStyle = tint('#f1f5f9');
      ctx.fillRect(-22, -40, 44, 48);
      ctx.fillStyle = tint('#cbd5e1');
      ctx.fillRect(-22, -40, 17, 48);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-4, -26, 15, 12, 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-2, -24, 7, 4);
      ctx.fillStyle = Math.sin(rig.time * 5) > 0 ? '#f43f5e' : '#7f1d1d';
      ctx.fillRect(7, -24, 2.5, 2.5);
      ctx.fillStyle = tint('#f97316');
      ctx.fillRect(-22, -8, 44, 2.5);
    }
  });
  ctx.restore();
}

function drawScarf(ctx: Ctx, rig: CharacterRig, look: HeroLook, radius: number): void {
  if (!look.scarfId || look.scarfId === 'scarf_none') return;
  const { x, y } = rig.neck;
  const blow = clamp(-rig.sway, -0.7, 1.2);
  const tail = (phase: number, len: number): Tube => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const wave = Math.sin(rig.time * 8.5 - i * 0.95 + phase) * u * (2.4 + Math.abs(blow) * 3);
      const along = u * len;
      pts.push({
        x: x - radius * 0.6 - along * (0.28 + blow * 0.72),
        y: y + 2 + along * (0.95 - Math.abs(blow) * 0.72) + wave + rig.lift * u * 12,
      });
    }
    return { pts, width: (t) => lerp(2.8, 4.2, t), fur: 0, seed: 1 };
  };
  const style = { base: look.scarfColor, shadow: darken(look.scarfColor, 0.34) };
  drawLimb(ctx, tail(1.4, 21), { ...style, base: darken(look.scarfColor, 0.18) });
  drawLimb(ctx, tail(0, 27), style);
  const wrap: Tube = {
    pts: limbPoints({ a: { x: x - radius, y: y - 2 }, b: { x: x + 1, y: y + 7 }, c: { x: x + radius, y: y - 1 } }, 8, 1),
    width: () => 4,
    fur: 0,
    seed: 1,
  };
  drawLimb(ctx, wrap, { ...style, gloss: 0.2 });
}

function drawHat(ctx: Ctx, rig: CharacterRig, look: HeroLook, top: number, r: number): void {
  const id = look.hatId;
  if (!id || id === 'hat_none' || id === 'hat_goggles') return;
  ctx.save();
  // Hats bounce a touch behind the head
  ctx.translate(1, top + rig.lift * 2.4);
  ctx.rotate(rig.sway * 0.08);
  const s = r / 17;
  ctx.scale(s, s);
  if (id === 'hat_crown') {
    const crown = shape((p) => {
      p.moveTo(-13, 5);
      p.lineTo(-15, -11);
      p.lineTo(-7, -4);
      p.lineTo(0, -16);
      p.lineTo(7, -4);
      p.lineTo(15, -11);
      p.lineTo(13, 5);
    });
    const g = ctx.createLinearGradient(-14, 0, 14, 0);
    g.addColorStop(0, '#0891b2');
    g.addColorStop(0.55, '#67e8f9');
    g.addColorStop(1, '#ecfeff');
    solid(ctx, crown, g);
    [-15, 0, 15].forEach((cx, i) => solid(ctx, ellipsePath(cx, i === 1 ? -17 : -12, 2.2, 2.2), '#fef08a', undefined, 1.1));
  } else if (id === 'hat_halo') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.ellipse(0, -9 + Math.sin(rig.time * 3) * 1.4, 14, 4, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  } else if (id === 'hat_beanie') {
    drawBeanie(ctx, look.accent, true);
  } else if (id === 'hat_ushanka') {
    solid(ctx, shape((p) => p.roundRect(-18, -11, 36, 18, 8)), '#92501c', { color: '#5f300c', dx: 6, dy: -3 });
    const flap = furBlob(6.5, 11, 11, 2.4, 3, rig.sway);
    ctx.save();
    ctx.translate(-17, 13);
    ctx.rotate(rig.sway * 0.35);
    solid(ctx, flap, '#fef3c7', { color: '#e2c98f', dx: 3, dy: -2 });
    ctx.restore();
    const band = furBlob(18, 5.5, 18, 2.4, 6, rig.sway);
    ctx.translate(1, 3);
    solid(ctx, band, '#fef3c7', { color: '#e2c98f', dx: 5, dy: -2 });
  } else if (id === 'hat_visor') {
    const v = shape((p) => p.roundRect(-6, 9, 30, 11, 5));
    const g = ctx.createLinearGradient(-6, 0, 24, 0);
    g.addColorStop(0, '#7c3aed');
    g.addColorStop(0.5, '#22d3ee');
    g.addColorStop(1, '#a5f3fc');
    line(ctx, [-18, 13, -4, 14], 4.5);
    solid(ctx, v, g);
    const sweep = ((rig.time * 14) % 40) - 8;
    ctx.save();
    ctx.clip(v);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(sweep, 8, 3.5, 14);
    ctx.restore();
  } else if (id === 'hat_bucket') {
    const crown = shape((p) => {
      p.moveTo(-15, 4);
      p.quadraticCurveTo(-15, -13, -10, -14);
      p.quadraticCurveTo(0, -17, 11, -14);
      p.quadraticCurveTo(15, -12, 16, 4);
    });
    solid(ctx, crown, '#96603a', { color: '#6b3f22', dx: 9, dy: -1 });
    const brim = shape((p) => {
      p.moveTo(-15, 1);
      p.quadraticCurveTo(-26, 6, -27, 12);
      p.quadraticCurveTo(-10, 6, 2, 8);
      p.quadraticCurveTo(18, 8, 28, 12);
      p.quadraticCurveTo(25, 3, 16, 1);
      p.quadraticCurveTo(0, 5, -15, 1);
    });
    solid(ctx, brim, '#a56c42', { color: '#75472a', dx: 12, dy: -1 });
  } else if (id === 'hat_headband') {
    drawHeadband(ctx, rig, '#64748b');
  }
  ctx.restore();
}

function drawBeanie(ctx: Ctx, color: string, pom: boolean): void {
  if (pom) solid(ctx, furBlob(4.6, 4.6, 9, 1.8, 2, 0), '#f8fafc', undefined, 1.6);
  const dome = shape((p) => {
    p.moveTo(-17, 6);
    p.bezierCurveTo(-18, -14, 18, -15, 18, 6);
  });
  ctx.save();
  if (pom) ctx.translate(0, 6);
  solid(ctx, dome, color, { color: darken(color, 0.4), dx: 7, dy: -1 });
  const cuff = shape((p) => p.roundRect(-19, 1, 38, 8, 3.5));
  solid(ctx, cuff, lighten(color, 0.14), { color: darken(color, 0.25), dx: 8, dy: -1 });
  for (let i = -3; i <= 3; i++) line(ctx, [i * 5, 3, i * 5, 7], 1, 'rgba(10,16,32,0.35)');
  ctx.restore();
}

function drawHeadband(ctx: Ctx, rig: CharacterRig, color: string): void {
  const w = Math.sin(rig.time * 9) * 2.5;
  for (const k of [0, 1]) {
    const tail = shape((p) => {
      p.moveTo(-18, 10);
      p.quadraticCurveTo(-26 + rig.sway * 5, 9 + k * 6 + w, -33 + rig.sway * 8, 10 + k * 9 - w + rig.lift * 5);
      p.lineTo(-29 + rig.sway * 8, 16 + k * 9 - w + rig.lift * 5);
      p.quadraticCurveTo(-24, 14 + k * 5, -18, 14);
    });
    solid(ctx, tail, darken(color, 0.12 + k * 0.14), undefined, 1.7);
  }
  const band = shape((p) => {
    p.moveTo(-20, 7);
    p.quadraticCurveTo(0, 3, 21, 8);
    p.lineTo(21, 14);
    p.quadraticCurveTo(0, 9, -20, 14);
  });
  solid(ctx, band, color, { color: darken(color, 0.3), dx: 8, dy: 0 }, 1.8);
  solid(ctx, ellipsePath(-19, 11, 3.6, 4.4), color, undefined, 1.7);
}

/* ------------------------------------------------------------------ */
/* Lofi the Yeti (and the furry crew variants)                         */
/* ------------------------------------------------------------------ */

const YETI_TORSO = [9.5, 14.5, 14.5, 13.5, 11.5];

function drawYeti(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur, furShadow, skin } = look;
  const near: TubeStyle = { base: fur, shadow: furShadow, strands: true };
  const far: TubeStyle = { base: mixHex(fur, furShadow, 0.7), shadow: darken(furShadow, 0.14) };

  drawBareFoot(ctx, rig.backLeg, darken(skin, 0.18));
  drawLimb(ctx, limbTube(rig.backLeg, 8.4, 7.6, 7.8, 2.6, 11), far);
  drawHand(ctx, rig.backArm, darken(skin, 0.18), 4.6, rig.fists);
  drawLimb(ctx, limbTube(rig.backArm, 6.4, 6, 6.2, 2.4, 12), far);
  if (look.outfitId === 'outfit_astronaut') drawBackpack(ctx, rig, '#e2e8f0', look.accent);

  drawBareFoot(ctx, rig.frontLeg, skin);
  const leg = limbTube(rig.frontLeg, 9, 8, 8.2, 2.7, 13);
  const torso = torsoTube(rig, YETI_TORSO, 2.8, 1);
  const legPath = tubePath(leg);
  const torsoPath = tubePath(torso);
  ink(ctx, legPath);
  ink(ctx, torsoPath);
  fillTube(ctx, torso, torsoPath, near);
  fillTube(ctx, leg, legPath, near);
  drawOutfit(ctx, rig, look, YETI_TORSO);

  if (look.variant === 'ronin' && look.outfitId === 'outfit_none') {
    inTorso(ctx, rig, () => {
      line(ctx, [-13, -31, 13, -5], 9);
      line(ctx, [-13, -31, 13, -5], 5.4, tint('#fb7185'));
    });
  }

  drawScarf(ctx, rig, look, 11);
  drawYetiHead(ctx, rig, look);

  drawHand(ctx, rig.frontArm, skin, 5.2, rig.fists);
  const arm = limbTube(rig.frontArm, 6.8, 6.4, 6.7, 2.6, 14);
  const armPath = tubePath(arm);
  ink(ctx, armPath);
  fillTube(ctx, arm, armPath, near);
}

function drawBackpack(ctx: Ctx, rig: CharacterRig, shell: string, light: string): void {
  inTorso(ctx, rig, () => {
    solid(ctx, shape((p) => p.roundRect(-25, -36, 17, 29, 6)), shell, { color: darken(shell, 0.3), dx: 4, dy: -3 });
    ctx.fillStyle = tint(light);
    ctx.fillRect(-21, -28, 4, 11);
    line(ctx, [-23, -13, -12, -13], 1.2);
  });
}

/** Shaggy ruff and crown, clockwise from the brow: [tip x, tip y, base x, base y]. */
const YETI_TUFTS: [number, number, number, number][] = [
  [24, -20.5, 19, -19.5], [15.5, -26, 13, -21], [9, -26, 7, -21.5], [3, -28.5, 1.5, -22.5], [-3.5, -26.5, -4.5, -21.5],
  [-9.5, -25, -9, -19.5], [-14.5, -21.5, -12.5, -15.5], [-17, -16, -15, -9], [-20, -3, -18, 0], [-25.5, 1, -20.5, 4],
  [-27.5, 7, -21, 9], [-27, 14, -20, 13.5], [-22.5, 19.5, -16.5, 17], [-18, 23.5, -12, 18.5], [-13.5, 27, -7.5, 20],
  [-5, 26, -2.5, 20.5], [2.5, 29.5, 5, 21], [9.5, 27, 11, 20.5], [15.5, 27, 16, 19], [21.5, 24, 19.5, 15], [25.5, 18, 21, 10],
];

export type MysticEyes = 'glow' | 'closed' | 'sleepy' | 'drops' | 'coins';

interface YetiFace {
  fur: string;
  furShadow: string;
  skin: string;
  jaw: string;
  t: number;
  sway: number;
  mood: Mood;
  look: Pt;
  blink: number;
  eyes?: MysticEyes;
  glow?: string;
  teeth?: boolean;
  shades?: boolean;
}

/** Lofi's head: stubby horns, blue eye mask, pale jaw, wavy lips and a beard ruff. */
function paintYetiHead(ctx: Ctx, f: YetiFace): void {
  const skinDark = darken(f.skin, 0.3);
  const drift = f.sway * 2.6 + Math.sin(f.t * 2.2) * 0.35;

  // Stubby horns poke out behind the hair
  for (const [x, y, s] of [[-7, -20.5, -1], [18.4, -20.5, 1]] as const) {
    const horn = shape((p) => {
      p.moveTo(x - 3.2, y + 3);
      p.quadraticCurveTo(x - 3.4 + s, y - 4, x + s * 1.6 - 0.6, y - 8);
      p.quadraticCurveTo(x + 3.6, y - 3, x + 3.2, y + 3);
    });
    solid(ctx, horn, f.skin, { color: skinDark, dx: 1.5, dy: -0.6 }, 1.5);
  }

  const hood = shape((p) => {
    p.moveTo(22.5, -15.5);
    let bx = 22.5;
    let by = -15.5;
    for (const [tx, ty, x, y] of YETI_TUFTS) {
      const k = clamp((Math.hypot(tx, ty) - 18) / 10, 0, 1) * drift;
      p.quadraticCurveTo((bx + tx) / 2 + (tx - x) * 0.24, (by + ty) / 2 + (ty - y) * 0.2, tx + k, ty);
      p.quadraticCurveTo((x + tx) / 2 - (tx - x) * 0.1, (y + ty) / 2, x, y);
      bx = x;
      by = y;
    }
    p.lineTo(22, 0);
  });
  ink(ctx, hood, 1.8);
  ctx.save();
  ctx.clip(hood);
  ctx.fillStyle = tint(f.fur);
  ctx.fill(hood);
  ctx.fillStyle = tint(f.furShadow);
  ctx.beginPath();
  ctx.moveTo(-32, -8);
  for (const [x, y] of [[-17, -8], [-14.5, -2], [-16.5, 4], [-13, 8], [-14.5, 13], [-10, 15], [-10, 20], [-4, 18.5], [-2, 23], [4, 19.5], [8, 23], [13, 18.5], [17, 21], [23, 14]]) ctx.lineTo(x, y);
  ctx.lineTo(30, 34);
  ctx.lineTo(-32, 34);
  ctx.fill();
  ctx.restore();

  // Loose strands inside the crown and the ruff
  for (const s of [
    [-11, -17, -9.4, -15, -9.8, -12.5], [-5, -22, -3.4, -20.5, -3.4, -18.6], [2.6, -23.6, 3, -21.6, 2, -19.8],
    [8, -22, 8, -20, 7, -18.4], [14, -21.6, 13.6, -20, 12.4, -18.6], [-18.5, 7, -16, 6, -14, 6.4], [-16, 13.6, -14, 12, -12, 12],
    [-7, 21.4, -6, 19, -4, 17.8], [7, 22, 7.4, 20, 9, 18.6], [16.6, 19.6, 16.6, 17.8, 17.8, 16],
  ]) line(ctx, s, 1);

  // Big round ear
  solid(ctx, ellipsePath(-17.4, -6.4, 5, 6.7, 0.12), f.skin, { color: skinDark, dx: 1.4, dy: -0.6 }, 1.6);
  line(ctx, [-19, -9.6, -14.2, -10, -15.6, -3], 1.3);

  // Pale jaw first, the blue mask sits on top of it
  const jaw = shape((p) => {
    p.moveTo(-9, -4);
    p.bezierCurveTo(-11, 1, -11.6, 9, -7.4, 13.4);
    p.bezierCurveTo(-1, 17, 13, 17.4, 20, 12.6);
    p.bezierCurveTo(24.6, 9, 24.4, 2, 23.8, -4);
  });
  solid(ctx, jaw, f.jaw, { color: mixHex(f.jaw, '#5a6b8c', 0.34), dx: 2.4, dy: -2.4 }, 1.6);
  const mask = shape((p) => {
    p.moveTo(-8.4, -13.6);
    p.bezierCurveTo(-5, -20.4, 5.6, -21, 9.6, -16.4);
    p.bezierCurveTo(13, -20.8, 21, -20, 23.4, -15.4);
    p.bezierCurveTo(24.6, -10, 24.6, -5, 23.6, -0.6);
    p.quadraticCurveTo(16, 1.6, 9, 0.6);
    p.quadraticCurveTo(-1, 1.8, -8.2, -2.6);
    p.quadraticCurveTo(-9, -8, -8.4, -13.6);
  });
  solid(ctx, mask, f.skin, { color: skinDark, dx: 1.8, dy: -1 }, 1.5);

  const pinch = f.mood === 'effort' ? 1.8 : 0;
  const raise = f.mood === 'happy' || f.mood === 'hurt' ? -1.2 : 0;
  // Furrowed brow and the folds over and under each eye
  line(ctx, [9.4, -16.6, 8.2, -13.6, 9.2, -10.6], 1.5);
  line(ctx, [-6, -12 + raise, 1, -18.2 + raise, 8, -13 + raise + pinch], 1.4);
  line(ctx, [-6.4, -14.6 + raise, 0.6, -20.4 + raise, 7.6, -15.6 + raise + pinch], 0.9, skinDark);
  line(ctx, [11, -13 + raise + pinch, 17, -18 + raise, 23, -12.4 + raise], 1.4);
  line(ctx, [-5.4, -4.6, 0.6, -1.8, 5.4, -3.4], 0.9);
  line(ctx, [14.4, -3.2, 18.6, -2, 22.6, -4.4], 0.9);

  if (f.shades) {
    line(ctx, [-13, -11, 23, -11], 2.2);
    const lens = shape((p) => {
      p.roundRect(-6, -13.4, 14, 9, 2.4);
      p.roundRect(11, -13.4, 12.4, 9, 2.4);
    });
    solid(ctx, lens, '#0b1020', undefined, 1);
    line(ctx, [-2, -6.6, 2, -12], 1.5, '#e2e8f0');
    line(ctx, [14, -6.6, 18, -12], 1.5, '#e2e8f0');
  } else {
    for (const [x, y, rx, ry] of [[1.6, -8.8, 7, 4], [17.2, -9, 6.3, 3.8]] as const) {
      if (f.eyes === 'closed') {
        line(ctx, [x - rx * 0.9, y, x, y + 4.4, x + rx * 0.9, y - 0.4], 1.7);
        continue;
      }
      if (f.eyes === 'coins' || f.eyes === 'drops') {
        const lens =
          f.eyes === 'coins'
            ? ellipsePath(x, y, 5.6, 5.6)
            : shape((p) => {
                p.moveTo(x, y - 8);
                p.bezierCurveTo(x + 2, y - 3, x + 6, y - 1, x + 5.8, y + 2);
                p.bezierCurveTo(x + 5, y + 7, x - 5, y + 7, x - 5.8, y + 2);
                p.bezierCurveTo(x - 6, y - 1, x - 2, y - 3, x, y - 8);
              });
        solid(ctx, lens, f.eyes === 'coins' ? '#fde047' : '#e8fbff', { color: f.eyes === 'coins' ? '#d97706' : '#7dd3fc', dx: 1.6, dy: -1.4 }, 1.7);
        if (f.eyes === 'coins') suiDrop(ctx, x, y, 3, '#92400e');
        else line(ctx, [x + 2.4, y - 2.6, x - 4, y + 1, x + 1.6, y + 4], 2.2);
        continue;
      }
      if (f.mood === 'ko' || f.mood === 'happy' || f.mood === 'hurt') {
        drawEye(ctx, x, y, rx * 0.86, ry, { look: f.look, blink: 0, lidColor: f.skin, mood: f.mood });
        continue;
      }
      const almond = shape((p) => {
        p.moveTo(x - rx, y + 0.8);
        p.bezierCurveTo(x - rx * 0.5, y - ry * 1.35, x + rx * 0.5, y - ry * 1.35, x + rx, y + 0.2);
        p.bezierCurveTo(x + rx * 0.4, y + ry * 1.25, x - rx * 0.5, y + ry * 1.25, x - rx, y + 0.8);
      });
      if (f.eyes === 'glow') {
        ctx.save();
        ctx.shadowColor = f.glow ?? '#ffffff';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#ffffff';
        ctx.fill(almond);
        ctx.restore();
        ink(ctx, almond, 0.7, darken(f.skin, 0.5));
        ctx.fillStyle = '#ffffff';
        ctx.fill(almond);
        continue;
      }
      ink(ctx, almond, 0.8);
      ctx.save();
      ctx.clip(almond);
      ctx.fillStyle = '#ffffff';
      ctx.fill(almond);
      const px = x + clamp(f.look.x, -1, 1) * 2.4;
      const py = y - 0.2 + f.look.y * 0.8;
      ctx.fillStyle = '#05070d';
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px - 1.1, py - 1.4, 1, 0, TAU);
      ctx.fill();
      const lid = Math.max(f.blink, f.eyes === 'sleepy' ? 0.5 : f.mood === 'effort' ? 0.3 : 0.12);
      ctx.fillStyle = tint(mixHex(f.skin, skinDark, 0.3));
      ctx.beginPath();
      ctx.rect(x - rx, y - ry - 1, rx * 2, 1 + lid * ry * 2);
      ctx.fill();
      line(ctx, [x - rx, y - ry + lid * ry * 2, x + rx, y - ry + lid * ry * 2], 1.3);
      ctx.restore();
    }
  }

  // Button nose
  const nose = shape((p) => {
    p.moveTo(6.4, -6);
    p.bezierCurveTo(5, -3, 3.6, -1.4, 5.4, 0.4);
    p.bezierCurveTo(7.4, 1.8, 11.6, 1.8, 13.4, 0.2);
    p.bezierCurveTo(14.8, -1.6, 12.8, -3.4, 12, -6);
  });
  ctx.fillStyle = tint(f.skin);
  ctx.fill(nose);
  line(ctx, [6, -4.6, 3.4, -0.4, 6.4, 1], 1.4);
  line(ctx, [12.4, -4.6, 15.2, -0.6, 12.6, 1], 1.4);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(7.2, -1.6, 1.15, 1, 0.3, 0, TAU);
  ctx.ellipse(11.6, -1.6, 1.15, 1, -0.3, 0, TAU);
  ctx.fill();

  // Enormous wavy lips
  if (f.mood === 'happy' || f.mood === 'hurt' || f.mood === 'ko') {
    const h = f.mood === 'happy' ? 9 : 6.4;
    const lips = shape((p) => {
      p.moveTo(-6.4, 3.4);
      p.bezierCurveTo(0, 1, 4, 3.4, 9.4, 2);
      p.bezierCurveTo(14, 3.4, 20, 1, 24.4, 3.6);
      p.bezierCurveTo(23, 4 + h, 15, 5.6 + h, 9, 5.6 + h);
      p.bezierCurveTo(2, 5.6 + h, -4.6, 4 + h, -6.4, 3.4);
    });
    solid(ctx, lips, f.skin, { color: skinDark, dx: 0.8, dy: -1.4 }, 1.5);
    const gap = ellipsePath(9.4, 3.4 + h * 0.5, 10.6, h * 0.4);
    ink(ctx, gap, 0.7);
    ctx.save();
    ctx.clip(gap);
    ctx.fillStyle = '#5b1029';
    ctx.fill(gap);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, 0, 28, 3.4 + h * 0.18);
    ctx.fillStyle = '#ff7d92';
    ctx.beginPath();
    ctx.ellipse(9.4, 4 + h * 0.95, 6, h * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else {
    const open = f.teeth || f.mood === 'effort' ? 3 : 0;
    const lower = shape((p) => {
      p.moveTo(-7.2, 3.4);
      p.bezierCurveTo(0, 6 + open, 14, 6.4 + open, 24.8, 4);
      p.bezierCurveTo(23, 9.6 + open, 13, 10.4 + open, 6, 10 + open);
      p.bezierCurveTo(-2, 9.6 + open, -6.4, 7 + open * 0.6, -7.2, 3.4);
    });
    solid(ctx, lower, f.skin, { color: skinDark, dx: 0.6, dy: -1.5 }, 1.5);
    if (open) {
      const teeth = shape((p) => {
        p.moveTo(-5.4, 3.4);
        p.quadraticCurveTo(9, 2.6, 23.6, 3.8);
        p.quadraticCurveTo(9, 10.6, -5.4, 3.4);
      });
      ink(ctx, teeth, 0.7);
      ctx.save();
      ctx.clip(teeth);
      ctx.fillStyle = '#fffdf2';
      ctx.fill(teeth);
      for (let i = 0; i < 7; i++) line(ctx, [-2 + i * 3.7, 1, -2 + i * 3.7, 9], 0.8);
      line(ctx, [-6, 5, 25, 5.2], 0.8);
      ctx.restore();
    }
    const upper = shape((p) => {
      p.moveTo(-7.4, 3.6);
      p.bezierCurveTo(-8.4, 0.6, -3, 1, 0.6, 1.4);
      p.bezierCurveTo(4, 1.8, 6, 3.4, 9.2, 1.4);
      p.bezierCurveTo(13, 0, 15, 2.6, 18.4, 1.6);
      p.bezierCurveTo(22, 0.4, 26.4, 1.8, 25, 4.2);
      p.bezierCurveTo(18, 5.4, 14, 3.8, 9.6, 5.2);
      p.bezierCurveTo(4, 6.4, 0, 4.4, -7.4, 3.6);
    });
    solid(ctx, upper, f.skin, { color: skinDark, dx: 0.6, dy: -0.9 }, 1.4);
    line(ctx, [2, 8.4 + open, 8, 9 + open, 14, 8.6 + open], 0.9, 'rgba(255,255,255,0.4)');
  }
}

function drawYetiHead(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur, furShadow, skin } = look;
  const t = rig.time;
  ctx.save();
  ctx.translate(rig.head.x, rig.head.y - 1);
  ctx.rotate(rig.headTilt);
  paintYetiHead(ctx, {
    fur, furShadow, skin, t,
    jaw: mixHex(fur, '#a9b0bd', 0.42),
    sway: rig.sway,
    mood: rig.mood,
    look: gaze(rig),
    blink: blinkAmount(t),
    shades: look.variant === 'street',
  });

  if (look.variant === 'neon') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(-1, -4, 23, Math.PI * 1.04, Math.PI * 1.74);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    solid(ctx, ellipsePath(-17, -5, 6, 8.6), '#38bdf8', { color: '#0369a1', dx: 2, dy: -1 });
    solid(ctx, ellipsePath(-17, -5, 2.6, 4), '#e0f2fe', undefined, 0.8);
  }
  if (look.variant === 'ronin') {
    ctx.save();
    ctx.translate(1, -27);
    drawHeadband(ctx, rig, '#fb7185');
    ctx.restore();
  }

  // Cold breath
  if (rig.idle) {
    const p = (t % 3.4) / 1.3;
    if (p < 1) {
      ctx.fillStyle = `rgba(224, 242, 254, ${0.42 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(28 + p * 13, 6 - p * 5, 2 + p * 4, 0, TAU);
      ctx.arc(32 + p * 17, 4 - p * 8, 1.4 + p * 3, 0, TAU);
      ctx.fill();
    }
  }
  ctx.translate(3, 0);
  drawHat(ctx, rig, look, -20, 21);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Mystic yetis: every power-up is one of them                         */
/* ------------------------------------------------------------------ */

export type MysticKind = 'shield' | 'rage' | 'magnet' | 'heal' | 'slow_mo' | 'mega_shot' | 'frost_blade' | 'triple_shot';

interface MysticLook {
  sky: [string, string];
  ring: string;
  fur: string;
  furShadow: string;
  skin: string;
  jaw: string;
  eyes?: MysticEyes;
  glow?: string;
  teeth?: boolean;
}

export const MYSTIC_LOOKS: Record<MysticKind, MysticLook> = {
  shield: { sky: ['#e0f7ff', '#4aa9e8'], ring: '#7dd3fc', fur: '#d6f3ff', furShadow: '#86c9f2', skin: '#3f8fd6', jaw: '#aadcf7', eyes: 'glow', glow: '#7dd3fc' },
  rage: { sky: ['#5a1405', '#150a08'], ring: '#fb923c', fur: '#ffb52e', furShadow: '#f0641a', skin: '#ff8420', jaw: '#ffd75a', eyes: 'glow', glow: '#fff3b0', teeth: true },
  magnet: { sky: ['#7c3aed', '#2e1065'], ring: '#fcd34d', fur: '#ffdb57', furShadow: '#d48f13', skin: '#a8620f', jaw: '#ffe9a3', eyes: 'coins' },
  heal: { sky: ['#fbcfe8', '#6ee7b7'], ring: '#4ade80', fur: '#eafff0', furShadow: '#9fdcb4', skin: '#48ad72', jaw: '#c9efd4', eyes: 'closed' },
  slow_mo: { sky: ['#312e81', '#0b0a2a'], ring: '#a78bfa', fur: '#b49cff', furShadow: '#6a49d6', skin: '#4338ca', jaw: '#9d8cf0', eyes: 'sleepy' },
  mega_shot: { sky: ['#334155', '#0b1120'], ring: '#fde047', fur: '#5b6b8c', furShadow: '#2c3852', skin: '#f2c21a', jaw: '#93a1ba', eyes: 'glow', glow: '#fde047', teeth: true },
  frost_blade: { sky: ['#c4ec6a', '#6fae32'], ring: '#d9f99d', fur: '#ffffff', furShadow: '#c3c9d8', skin: '#b79be0', jaw: '#e4d9f2', eyes: 'closed', teeth: true },
  triple_shot: { sky: ['#93d2ff', '#2f7df0'], ring: '#38bdf8', fur: '#4fb0ff', furShadow: '#1f73e6', skin: '#2563d8', jaw: '#8bdcff', eyes: 'drops' },
};

/** Scenery behind (`back`) or gear in front of a mystic yeti's head. */
function mysticExtras(ctx: Ctx, kind: MysticKind, back: boolean): void {
  const flame = (x: number, y: number, s: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y - s * 2);
    ctx.quadraticCurveTo(x + s * 1.3, y - s * 0.3, x + s * 0.7, y + s * 0.6);
    ctx.quadraticCurveTo(x, y + s * 1.2, x - s * 0.7, y + s * 0.6);
    ctx.quadraticCurveTo(x - s * 1.1, y - s * 0.4, x, y - s * 2);
    ctx.fill();
  };
  const bolt = (x: number, y: number, s: number) =>
    solid(ctx, shape((p) => [[2, -8], [-4, 1], [0, 1], [-2, 8], [5, -2], [1, -2], [4, -8]].forEach(([a, b]) => p.lineTo(x + a * s, y + b * s))), '#fde047', undefined, 1);
  if (back) {
    if (kind === 'rage') for (let i = 0; i < 9; i++) flame(-32 + i * 8, 12 - noise(i, 3) * 42, 3 + noise(i, 8) * 5, i % 2 ? '#f97316' : '#fbbf24');
    if (kind === 'slow_mo') {
      ctx.fillStyle = '#fef9c3';
      for (let i = 0; i < 16; i++) ctx.fillRect(-34 + noise(i, 1) * 68, -34 + noise(i, 2) * 60, 1.6, 1.6);
      ctx.beginPath();
      ctx.arc(-21, -23, 7, 0, TAU);
      ctx.fill();
    }
    if (kind === 'mega_shot') {
      bolt(-25, -20, 1.3);
      bolt(31, -14, 1);
    }
    if (kind === 'frost_blade') {
      line(ctx, [-30, -30, 26, 30], 5.4);
      line(ctx, [-30, -30, 26, 30], 2.6, '#e2e8f0');
    }
    if (kind === 'triple_shot') {
      for (let i = 0; i < 9; i++) suiDrop(ctx, -32 + noise(i, 4) * 64, -32 + noise(i, 6) * 48, 1.6 + noise(i, 2) * 2.6, '#e0f2fe');
    }
    if (kind === 'heal') {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-32 + noise(i, 4) * 64, -30 + noise(i, 5) * 56, 3.2, 1.8, i, 0, TAU);
        ctx.fill();
      }
    }
    return;
  }
  if (kind === 'shield') {
    for (const [x, h, a] of [[-10, 11, -0.4], [-2, 15, -0.15], [8, 17, 0], [17, 12, 0.25]] as const) {
      ctx.save();
      ctx.translate(x, -19);
      ctx.rotate(a);
      solid(ctx, shape((p) => { p.moveTo(-3.6, 2); p.lineTo(-2.6, -h * 0.6); p.lineTo(0, -h); p.lineTo(3, -h * 0.55); p.lineTo(3.6, 2); }), '#f0fbff', { color: '#7cc7f0', dx: 2.4, dy: 0 }, 1.4);
      ctx.restore();
    }
  } else if (kind === 'rage') {
    for (const [x, s] of [[-9, 5], [-1, 7], [8, 8.4], [16, 6.4]] as const) {
      flame(x, -20, s, '#f0641a');
      flame(x, -19, s * 0.6, '#ffe27a');
    }
  } else if (kind === 'heal') {
    for (let i = 0; i < 5; i++) solid(ctx, ellipsePath(-8 + Math.cos((i / 5) * TAU) * 5, -20 + Math.sin((i / 5) * TAU) * 5, 4, 4), '#f9a8d4', undefined, 1);
    solid(ctx, ellipsePath(-8, -20, 2.8, 2.8), '#fde047', undefined, 0.8);
  } else if (kind === 'slow_mo') {
    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 11px Oxanium, sans-serif';
    ctx.fillText('z', 24, -18);
    ctx.font = '800 8px Oxanium, sans-serif';
    ctx.fillText('z', 31, -26);
  } else if (kind === 'frost_blade') {
    // Wide straw hat with a scar under the brim
    line(ctx, [-3, -14, 1, -3], 1.6, '#e11d48');
    const hat = shape((p) => {
      p.moveTo(-28, -10);
      p.quadraticCurveTo(-8, -20, 5, -35);
      p.quadraticCurveTo(20, -20, 37, -11);
      p.quadraticCurveTo(6, -4, -28, -10);
    });
    solid(ctx, hat, '#b8694a', { color: '#8a4630', dx: 5, dy: -2 }, 1.8);
    for (const x of [-15, -5, 5, 15, 25]) line(ctx, [5, -33, x, -9], 1, '#6d3423');
  } else if (kind === 'magnet') {
    ctx.save();
    ctx.translate(4, 24);
    solid(ctx, ellipsePath(0, 0, 6.4, 6.4), '#fde047', { color: '#d97706', dx: 1.6, dy: -1.6 }, 1.6);
    suiDrop(ctx, 0, 0, 3.4, '#92400e');
    ctx.restore();
  } else if (kind === 'mega_shot') {
    bolt(-15, 17, 0.9);
  }
}

const mysticSprites = new Map<string, HTMLCanvasElement>();

/** A framed mystic yeti, drawn once per size and then reused. */
export function mysticSprite(kind: MysticKind, px = 144): HTMLCanvasElement {
  const key = `${kind}:${px}`;
  const hit = mysticSprites.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  const m = MYSTIC_LOOKS[kind];
  ctx.scale(px / 88, px / 88);
  ctx.translate(44, 46);
  const disc = ellipsePath(0, 0, 36, 36);
  const g = ctx.createLinearGradient(0, -36, 0, 36);
  g.addColorStop(0, m.sky[0]);
  g.addColorStop(1, m.sky[1]);
  ink(ctx, disc, 4.6);
  ink(ctx, disc, 2.8, m.ring);
  ctx.fillStyle = g;
  ctx.fill(disc);
  ctx.save();
  // Hair and hats may break out of the top of the frame
  ctx.beginPath();
  ctx.rect(-44, -46, 88, 50);
  ctx.arc(0, 0, 36, 0, Math.PI);
  ctx.clip();
  ctx.save();
  ctx.clip(disc);
  mysticExtras(ctx, kind, true);
  ctx.translate(-2, 40);
  solid(ctx, furBlob(27, 19, 20, 4, 5, 0), m.fur, { color: m.furShadow, dx: 6, dy: -4 }, 1.8);
  ctx.restore();
  ctx.translate(-1, 3);
  ctx.scale(1.02, 1.02);
  paintYetiHead(ctx, { ...m, t: 0, sway: 0, mood: 'chill', look: { x: 0.2, y: 0 }, blink: 0 });
  mysticExtras(ctx, kind, false);
  ctx.restore();
  mysticSprites.set(key, canvas);
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Walrus                                                              */
/* ------------------------------------------------------------------ */

function drawWalrus(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hide } = look;
  const dark = darken(hide, 0.34);
  const near: TubeStyle = { base: hide, shadow: dark, gloss: 0.3 };
  const far: TubeStyle = { base: darken(hide, 0.24), shadow: darken(hide, 0.45) };
  const shirt = look.outfitId === 'outfit_none' || look.outfitId === 'outfit_hoodie' ? '#f8fafc' : look.outfitColor;
  const widths = [13, 18.5, 20.5, 19, 14];

  drawPaddleFoot(ctx, rig.backLeg, darken(hide, 0.3));
  drawLimb(ctx, limbTube(rig.backLeg, 10, 8.6, 7.4, 0, 1), far);
  drawHand(ctx, rig.backArm, darken(hide, 0.24), 5, rig.fists);
  drawLimb(ctx, limbTube(rig.backArm, 8.6, 7.6, 6, 0, 2), far);
  if (look.outfitId === 'outfit_astronaut') drawBackpack(ctx, rig, '#e2e8f0', look.accent);

  drawPaddleFoot(ctx, rig.frontLeg, darken(hide, 0.1));
  const leg = limbTube(rig.frontLeg, 11, 9.4, 7.8, 0, 3);
  const torso = torsoTube(rig, widths, 0, 4);
  const legPath = tubePath(leg);
  const torsoPath = tubePath(torso);
  ink(ctx, legPath);
  ink(ctx, torsoPath);
  fillTube(ctx, leg, legPath, near);
  fillTube(ctx, torso, torsoPath, near);

  // Cropped crew tee stretched over the belly
  const tee: Tube = { ...torso, pts: torso.pts.slice(0, 8), width: (t) => torso.width(t * 0.7) + 0.7 };
  const teePath = tubePath(tee);
  ink(ctx, teePath);
  fillTube(ctx, tee, teePath, { base: shirt, shadow: darken(shirt, 0.24) });
  ctx.save();
  ctx.clip(teePath);
  inTorso(ctx, rig, () => {
    drawPrint(ctx, rig, 'WAL', 6, -17, 9, look.outfitId === 'outfit_none' || look.outfitId === 'outfit_hoodie' ? '#0f766e' : '#ffffff');
    line(ctx, [-12, -9, 2, -5, 18, -10], 1, 'rgba(10,16,32,0.3)');
  });
  ctx.restore();

  drawScarf(ctx, rig, look, 14);
  drawWalrusHead(ctx, rig, look);

  drawHand(ctx, rig.frontArm, hide, 5.8, rig.fists);
  const arm = limbTube(rig.frontArm, 9.4, 8.4, 6.4, 0, 4);
  drawLimb(ctx, arm, near);
  const sleeve: Tube = { ...arm, pts: arm.pts.slice(0, 5), width: (t) => arm.width(t * 0.4) + 1.2 };
  drawLimb(ctx, sleeve, { base: shirt, shadow: darken(shirt, 0.24) });
}

function drawWalrusHead(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hide } = look;
  const dark = darken(hide, 0.32);
  const t = rig.time;
  ctx.save();
  ctx.translate(rig.head.x, rig.head.y);
  ctx.rotate(rig.headTilt);
  const dome = shape((p) => {
    p.moveTo(-18, 17);
    p.bezierCurveTo(-21, 2, -18, -22, 2, -22);
    p.bezierCurveTo(20, -22, 21, -4, 20, 6);
    p.bezierCurveTo(20, 16, 12, 20, 0, 20);
    p.quadraticCurveTo(-12, 21, -18, 17);
  });
  solid(ctx, dome, hide, { color: dark, dx: 6, dy: -1 });
  line(ctx, [-13, 12, -8, 16, -2, 16.5], 1.1, dark);

  // Tusks swing slightly with the body
  const swing = rig.sway * 0.12 + Math.sin(t * 2.6) * 0.015;
  for (const [tx, back] of [
    [13.5, true],
    [3, false],
  ] as const) {
    ctx.save();
    ctx.translate(tx, 11);
    ctx.rotate(swing);
    const tusk = shape((p) => {
      p.moveTo(-3.2, 0);
      p.bezierCurveTo(-3, 9, -1.4, 16, 1.4, 21);
      p.bezierCurveTo(3.4, 15, 3.8, 8, 3.2, 0);
    });
    solid(ctx, tusk, back ? '#efe6cf' : '#fffbeb', { color: '#d6c79e', dx: 1.8, dy: -1 }, 1.7);
    ctx.restore();
  }

  const pad = lighten(hide, 0.36);
  const puff = Math.sin(t * 2.6) * 0.35;
  solid(ctx, ellipsePath(14.6, 7, 8 + puff, 7.4), pad, { color: hide, dx: 1.6, dy: -2 }, 1.6);
  solid(ctx, ellipsePath(3.2, 7.4, 9 + puff, 8), pad, { color: hide, dx: 2, dy: -2.2 }, 1.6);
  solid(ctx, ellipsePath(9.6, 0.4, 4.4, 2.9), '#1b2740', undefined, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(10.6, -0.7, 1.7, 0.7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = dark;
  for (const [x, y] of [[0, 6], [3.4, 8.6], [-1.6, 9.6], [13.6, 6], [16.8, 8.2], [14, 10]]) {
    ctx.beginPath();
    ctx.arc(x, y, 0.8, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const w = Math.sin(t * 3 + i) * 0.8 + rig.sway * -2;
    line(ctx, [-3, 6 + i * 2.4, -10, 5 + i * 3.4, -16 + w, 3.4 + i * 5], 1);
    line(ctx, [19, 6 + i * 2.2, 24, 5 + i * 3, 28 + w, 3 + i * 4.6], 1);
  }
  if (rig.mood !== 'chill') drawMouth(ctx, 9, 15, 4, rig.mood, t);

  // Wide dive goggles: they hop when he takes a hit
  ctx.save();
  if (rig.mood === 'hurt' || rig.mood === 'ko') {
    const eye: EyeOpts = { look: { x: 0, y: 0 }, blink: 0, lidColor: hide, mood: rig.mood };
    drawEye(ctx, 2, -6, 4, 4, eye);
    drawEye(ctx, 14, -6, 3.6, 4, eye);
    ctx.translate(0, -9);
    ctx.rotate(-0.18);
  }
  line(ctx, [-19, -9, -8, -9], 8);
  line(ctx, [-18.4, -9, -8, -9], 4.6, tint('#334155'));
  const frame = shape((p) => {
    p.moveTo(-9, -13);
    p.quadraticCurveTo(7, -18.5, 21, -13.6);
    p.quadraticCurveTo(25, -9, 22, -2.6);
    p.quadraticCurveTo(17, 0.6, 12.4, -2.4);
    p.quadraticCurveTo(9.4, -4.6, 6.6, -2.2);
    p.quadraticCurveTo(0, 1.4, -8, -1.8);
    p.quadraticCurveTo(-11.6, -7, -9, -13);
  });
  const g = ctx.createLinearGradient(-6, -15, 18, 0);
  g.addColorStop(0, '#0f2f4a');
  g.addColorStop(0.55, '#1c7f9c');
  g.addColorStop(1, '#7ff0e0');
  ink(ctx, frame, 2.8);
  ctx.strokeStyle = tint('#f1f5f9');
  ctx.lineWidth = 3.2;
  ctx.stroke(frame);
  ctx.fillStyle = g;
  ctx.fill(frame);
  ctx.save();
  ctx.clip(frame);
  const eyeLook = gaze(rig);
  const shut = blinkAmount(t, 0.8);
  for (const x of [1, 15]) {
    ctx.fillStyle = 'rgba(236,254,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(x + eyeLook.x * 0.8, -7.6, 3.3, 3.5 * (1 - shut * 0.9), 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#071521';
    ctx.beginPath();
    ctx.ellipse(x + eyeLook.x * 1.7, -7.4, 1.8, 2 * (1 - shut * 0.9), 0, 0, TAU);
    ctx.fill();
  }
  const glint = ((t * 9) % 60) - 18;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(glint, -18);
  ctx.lineTo(glint + 3, -18);
  ctx.lineTo(glint - 4, 2);
  ctx.lineTo(glint - 7, 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  if (!look.hatId || look.hatId === 'hat_none' || look.hatId === 'hat_goggles') {
    // Three stubborn tufts on a bald dome
    for (const [x, a, h] of [[-3, -0.5, 9], [1, -0.05, 12], [5, 0.45, 8.5]] as const) {
      ctx.save();
      ctx.translate(x, -20);
      ctx.rotate(a + rig.sway * 0.25 + Math.sin(t * 2.4 + x) * 0.05);
      solid(ctx, shape((p) => { p.moveTo(-3, 2); p.quadraticCurveTo(-4, -h * 0.6, 1, -h); p.quadraticCurveTo(3.6, -h * 0.4, 3, 2); }), hide, { color: dark, dx: 1.6, dy: 0 }, 1.6);
      ctx.restore();
    }
  } else {
    drawHat(ctx, rig, look, -20, 19);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Ika                                                                 */
/* ------------------------------------------------------------------ */

function drawSquid(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hide, accent } = look;
  const t = rig.time;
  const dark = darken(hide, 0.36);
  const near: TubeStyle = { base: hide, shadow: dark, gloss: 0.4 };
  const far: TubeStyle = { base: darken(hide, 0.26), shadow: darken(hide, 0.48) };

  // Trailing tentacle skirt
  for (let k = 0; k < 4; k++) {
    const pts: Pt[] = [];
    const len = 25 + (k % 2) * 7;
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const wave = Math.sin(t * 5.2 - i * 0.75 + k * 1.5) * u * 5;
      pts.push({
        x: rig.hip.x - 6 + k * 4 - u * (6 - k * 3) + rig.sway * u * 24 + wave,
        y: rig.hip.y + 1 + u * len * (1 - Math.abs(rig.sway) * 0.35) + rig.lift * u * 15,
      });
    }
    drawLimb(ctx, { pts, width: (w) => lerp(4.4, 1.2, w), fur: 0, seed: k }, far);
  }

  const tentacle = (l: Limb, w: number, style: TubeStyle, curl: number) => {
    const tube = limbTube(l, w, w * 0.86, w * 0.62, 0, 1);
    const dx = l.c.x - l.b.x;
    const dy = l.c.y - l.b.y;
    const d = Math.hypot(dx, dy) || 1;
    const c = Math.sin(t * 4 + curl) * 0.25;
    tube.pts.push(
      { x: l.c.x + (dx / d) * 3.4 + curl * 1.6, y: Math.min(3, l.c.y + (dy / d) * 3.4) },
      { x: l.c.x + (dx / d) * 4 + curl * 5.4, y: Math.min(2.8, l.c.y + (dy / d) * 5 + c * 4) }
    );
    drawLimb(ctx, tube, style);
    ctx.fillStyle = tint(lighten(accent, 0.45));
    for (let i = 5; i < tube.pts.length - 1; i += 1.6) {
      const p = tubePoint(tube, i, tube.width(i / tube.pts.length) * -0.42);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.15, 0, TAU);
      ctx.fill();
    }
  };

  tentacle(rig.backLeg, 6, far, 1);
  tentacle(rig.backArm, 5, far, 0.6);
  tentacle(rig.frontLeg, 6.6, near, 1);
  const widths = [7, 10.5, 9.5, 10.5, 9];
  drawLimb(ctx, torsoTube(rig, widths, 0, 1), near);
  if (look.outfitId !== 'outfit_none' && look.outfitId !== 'outfit_hoodie') drawOutfit(ctx, rig, look, widths);
  else {
    inTorso(ctx, rig, () => {
      const glow = 0.55 + Math.sin(t * 3) * 0.3;
      ctx.globalAlpha *= glow;
      for (let i = 0; i < 3; i++) line(ctx, [-2, -25 + i * 8, 4, -22 + i * 8, 9, -26 + i * 8], 1.8, lighten(accent, 0.55));
    });
  }
  drawScarf(ctx, rig, look, 9);

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y);
  ctx.rotate(rig.headTilt);
  const tip = rig.sway * 11 + Math.sin(t * 2.4) * 1.5;
  const flap = Math.sin(t * 5) * 2;
  for (const s of [-1, 1]) {
    const fin = shape((p) => {
      p.moveTo(s * 10 + tip * 0.4, -20);
      p.quadraticCurveTo(s * 26 + tip * 0.7, -27 + flap * s, s * 25 + tip * 0.6, -11 + flap);
      p.quadraticCurveTo(s * 18, -10, s * 13, -7);
    });
    solid(ctx, fin, s < 0 ? dark : lighten(hide, 0.1), undefined);
  }
  const mantle = shape((p) => {
    p.moveTo(-18, 9);
    p.bezierCurveTo(-21, -8, -15 + tip * 0.6, -29, tip, -34);
    p.bezierCurveTo(16 + tip * 0.6, -28, 22, -8, 19, 9);
    p.bezierCurveTo(16, 17, 11, 12, 7, 15.5);
    p.bezierCurveTo(3, 18, -1, 12, -5, 15.5);
    p.bezierCurveTo(-10, 18, -15, 15, -18, 9);
  });
  solid(ctx, mantle, hide, { color: dark, dx: 6.5, dy: -0.5 });
  ctx.save();
  ctx.clip(mantle);
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.beginPath();
  ctx.ellipse(9 + tip * 0.5, -20, 3, 7.5, -0.42, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tint(lighten(accent, 0.2));
  for (const [x, y, r] of [[-7, -17, 1.7], [-2, -23, 1.2], [-11, -9, 1.3], [1, -17, 1]]) {
    ctx.globalAlpha = 0.45 + Math.sin(t * 4 + x) * 0.35;
    ctx.beginPath();
    ctx.arc(x + tip * 0.4, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // White arch from the crew emblem frames the face
  const arch = new Path2D();
  arch.moveTo(-15, 8);
  arch.quadraticCurveTo(-8, 12, -8, 4);
  arch.lineTo(-8, -5);
  arch.bezierCurveTo(-7, -18, 18, -18, 18, -5);
  arch.lineTo(18, 4);
  arch.quadraticCurveTo(18, 11, 22, 8);
  ctx.save();
  ctx.clip(mantle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = tint('#ffffff');
  ctx.lineWidth = 4.2;
  ctx.stroke(arch);
  ctx.restore();
  const eye: EyeOpts = { look: gaze(rig), blink: blinkAmount(t, 1.3), lidColor: hide, mood: rig.mood, iris: accent, pupil: 0.66 };
  drawEye(ctx, 5.4, -2.6, 7.6, 7.8, eye);
  drawMouth(ctx, 5.6, 9, 3, rig.mood, t);
  drawHat(ctx, rig, look, -25, 14);
  ctx.restore();

  tentacle(rig.frontArm, 5.6, near, 0.6);
}

/* ------------------------------------------------------------------ */
/* Sui Droplet                                                         */
/* ------------------------------------------------------------------ */

function drawDroplet(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hue } = look;
  const t = rig.time;
  const deep = darken(hue, 0.42);
  const near: TubeStyle = { base: hue, shadow: mixHex(hue, deep, 0.6), gloss: 0.62 };
  const far: TubeStyle = { base: mixHex(hue, deep, 0.5), shadow: deep, gloss: 0.2 };

  drawPaddleFoot(ctx, rig.backLeg, mixHex(hue, deep, 0.5), 0);
  drawLimb(ctx, limbTube(rig.backLeg, 6.4, 5.2, 4.8, 0, 1), far);
  drawHand(ctx, rig.backArm, mixHex(hue, deep, 0.5), 4.2, rig.fists);
  drawLimb(ctx, limbTube(rig.backArm, 5, 4.4, 4, 0, 1), far);
  drawPaddleFoot(ctx, rig.frontLeg, hue, 0);
  drawLimb(ctx, limbTube(rig.frontLeg, 7, 5.6, 5, 0, 1), near);
  const widths = [6.5, 11, 13.5, 14, 10];
  drawLimb(ctx, torsoTube(rig, widths, 0, 2), near);
  if (look.outfitId !== 'outfit_none' && look.outfitId !== 'outfit_hoodie') drawOutfit(ctx, rig, look, widths);
  else inTorso(ctx, rig, () => suiDrop(ctx, 5, -13, 5.4, '#ffffff'));
  drawScarf(ctx, rig, look, 9);

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y);
  ctx.rotate(rig.headTilt);
  // Surface tension: the crown lags and the belly of the drop jiggles
  const tip = rig.sway * 15 + Math.sin(t * 2.8) * 2.2;
  const j = Math.sin(t * 5.6) * 0.7 + rig.lift * 2;
  const drop = shape((p) => {
    p.moveTo(tip, -37 + j);
    p.bezierCurveTo(4 + tip * 0.4, -25, 22 + j * 0.6, -11, 22 + j * 0.5, 3);
    p.bezierCurveTo(22 + j * 0.5, 14 - j, 12, 20, 1, 20);
    p.bezierCurveTo(-11, 20, -20 - j * 0.5, 14 - j, -20 - j * 0.5, 3);
    p.bezierCurveTo(-20 - j * 0.6, -11, -4 + tip * 0.4, -25, tip, -37 + j);
  });
  const g = ctx.createRadialGradient(8, -5, 3, 1, 1, 32);
  g.addColorStop(0, tint(lighten(hue, 0.62)));
  g.addColorStop(0.45, tint(hue));
  g.addColorStop(1, tint(deep));
  solid(ctx, drop, g);
  ctx.save();
  ctx.clip(drop);
  // Water line, caustics and rising bubbles inside the drop
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.moveTo(-30, -11);
  for (let x = -30; x <= 30; x += 5) ctx.lineTo(x, -13 + Math.sin(x * 0.2 + t * 3.4) * 1.8 + x * rig.sway * 0.14);
  ctx.lineTo(30, 30);
  ctx.lineTo(-30, 30);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const p = (t * (0.28 + i * 0.05) + i * 0.23) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.65 * (1 - p)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-14 + i * 7 + Math.sin(t * 3 + i) * 1.5, 18 - p * 30, 1.1 + (i % 3) * 0.6, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(1, 2, 16.5, -0.72, -0.12);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,240,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(1, 2, 16.6, 1.9, 2.9);
  ctx.stroke();
  ctx.restore();
  const eye: EyeOpts = { look: gaze(rig), blink: blinkAmount(t, 2.1), lidColor: hue, mood: rig.mood, pupil: 0.82 };
  drawEye(ctx, -1.5, 1, 4.6, 6, eye);
  drawEye(ctx, 12, 1, 4.1, 5.8, eye);
  ctx.fillStyle = 'rgba(255, 142, 170, 0.6)';
  ctx.beginPath();
  ctx.ellipse(-7, 8.6, 3.2, 1.8, 0, 0, TAU);
  ctx.ellipse(17, 8.6, 2.5, 1.7, 0, 0, TAU);
  ctx.fill();
  drawMouth(ctx, 5.4, 9, 3.6, rig.mood, t);
  drawHat(ctx, rig, look, -20, 15);
  ctx.restore();

  drawHand(ctx, rig.frontArm, hue, 4.8, rig.fists);
  drawLimb(ctx, limbTube(rig.frontArm, 5.6, 4.9, 4.4, 0, 1), near);
}

/* ------------------------------------------------------------------ */
/* Scallop                                                             */
/* ------------------------------------------------------------------ */

/** Two pointed shell ears on the hinge. */
function shellEars(ctx: Ctx, r: number, pearl: string): void {
  for (const [x, y, a] of [[-r * 0.36, -r * 0.92, -0.5], [r * 0.46, -r * 0.9, 0.55]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    solid(ctx, shape((p) => { p.moveTo(-r * 0.27, r * 0.3); p.quadraticCurveTo(-r * 0.2, -r * 0.24, 0, -r * 0.4); p.quadraticCurveTo(r * 0.24, -r * 0.1, r * 0.27, r * 0.3); }), lighten(pearl, 0.75), { color: pearl, dx: r * 0.12, dy: 0 }, 2);
    ctx.restore();
  }
}

function fan(r: number, ribs: number, squash: number): Path2D {
  return shape((p) => {
    p.moveTo(-r * 0.24, 0);
    for (let i = 0; i <= ribs; i++) {
      const a = Math.PI + (i / ribs) * Math.PI;
      const am = Math.PI + ((i + 0.5) / ribs) * Math.PI;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * squash;
      if (i === 0) p.lineTo(x, y);
      if (i < ribs) {
        const a2 = Math.PI + ((i + 1) / ribs) * Math.PI;
        p.quadraticCurveTo(Math.cos(am) * r * 1.16, Math.sin(am) * r * squash * 1.16, Math.cos(a2) * r, Math.sin(a2) * r * squash);
      }
    }
    p.lineTo(r * 0.24, 0);
  });
}

function drawValve(ctx: Ctx, r: number, squash: number, pearl: string, trim: string, flip: boolean): void {
  ctx.save();
  if (flip) ctx.scale(1, -1);
  const path = fan(r, 7, squash);
  const g = ctx.createRadialGradient(r * 0.3, -r * 0.5, 1, 0, 0, r * 1.2);
  g.addColorStop(0, tint('#ffffff'));
  g.addColorStop(0.45, tint(pearl));
  g.addColorStop(1, tint(mixHex(pearl, '#475075', 0.42)));
  solid(ctx, path, g);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = 'rgba(60, 60, 130, 0.22)';
  ctx.fillRect(-r * 1.3, -r * 1.4, r * 0.85, r * 1.6);
  for (let i = 1; i < 7; i++) {
    const a = Math.PI + (i / 7) * Math.PI;
    line(ctx, [Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.12, Math.cos(a) * r, Math.sin(a) * r * squash], 1.7, '#252b45');
  }
  ctx.strokeStyle = tint(trim);
  ctx.lineWidth = 2.4;
  ctx.stroke(path);
  ctx.restore();
  ctx.restore();
}

function drawShellHero(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: pearl, skin, accent } = look;
  const t = rig.time;
  const near: TubeStyle = { base: skin, shadow: darken(skin, 0.34), gloss: 0.35 };
  const far: TubeStyle = { base: darken(skin, 0.24), shadow: darken(skin, 0.46) };

  const armored = (l: Limb, w: number, style: TubeStyle, isLeg: boolean, back: boolean) => {
    if (isLeg) drawPaddleFoot(ctx, l, back ? darken(accent, 0.3) : accent, 1);
    else drawHand(ctx, l, back ? darken(skin, 0.24) : skin, 4.8, rig.fists);
    const tube = limbTube(l, w, w * 0.9, w * 0.86, 0, 1);
    drawLimb(ctx, tube, style);
    const plate: Tube = { ...tube, pts: tube.pts.slice(6, 10), width: () => w * 1.12 };
    drawLimb(ctx, plate, { base: back ? darken(pearl, 0.24) : pearl, shadow: mixHex(pearl, '#7c6bb0', 0.45), gloss: 0.6 });
  };

  armored(rig.backLeg, 6.6, far, true, true);
  armored(rig.backArm, 5.4, far, false, true);
  inTorso(ctx, rig, () => {
    ctx.translate(-10, -15);
    ctx.rotate(-1.35);
    drawValve(ctx, 17, 0.85, darken(pearl, 0.12), accent, false);
  });
  armored(rig.frontLeg, 7.2, near, true, false);
  const widths = [8.5, 13, 12.5, 12, 10.5];
  drawLimb(ctx, torsoTube(rig, widths, 0, 1), near);
  if (look.outfitId !== 'outfit_none' && look.outfitId !== 'outfit_hoodie') drawOutfit(ctx, rig, look, widths);
  else {
    inTorso(ctx, rig, () => {
      ctx.save();
      ctx.translate(3, -14);
      drawValve(ctx, 11, 1.15, pearl, accent, false);
      ctx.restore();
      line(ctx, [-12, -3, 14, -3], 6.4);
      line(ctx, [-12, -3, 14, -3], 3.2, tint(accent));
    });
  }
  drawScarf(ctx, rig, look, 10);

  ctx.save();
  ctx.translate(rig.head.x + 2, rig.head.y + 5);
  ctx.rotate(rig.headTilt);
  const clack = rig.mood === 'happy' ? 0.35 + Math.abs(Math.sin(t * 9)) * 0.2 : rig.mood === 'hurt' ? 0.06 : 0.2 + Math.sin(t * 2.2) * 0.035;
  const gap = 5 + clack * 20;
  ctx.save();
  ctx.translate(0, gap * 0.52);
  drawValve(ctx, 19, 0.55, mixHex(pearl, '#cbd5e1', 0.3), accent, true);
  ctx.restore();
  // Soft mantle with the eyes peeking between the valves
  const inner = ellipsePath(1, 0, 18.5, gap * 0.78);
  solid(ctx, inner, '#1d2750', { color: '#121836', dx: 2, dy: 2 }, 1.8);
  ctx.save();
  ctx.clip(inner);
  ctx.fillStyle = tint(skin);
  ctx.beginPath();
  ctx.ellipse(2, gap * 0.72, 19, gap * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  const er = clamp(gap * 0.52, 2.6, 5.2);
  const eye: EyeOpts = { look: gaze(rig), blink: blinkAmount(t, 0.7), lidColor: skin, mood: rig.mood, iris: accent, pupil: 0.6 };
  drawEye(ctx, -2, -0.6, 5, er, eye);
  drawEye(ctx, 11, -0.6, 4.4, er, eye);
  ctx.save();
  ctx.translate(-1, -gap * 0.52);
  ctx.rotate(-clack * 0.55 + rig.sway * 0.08);
  shellEars(ctx, 22, pearl);
  drawValve(ctx, 22, 1.02, pearl, accent, false);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(8, -17, 6.4, 2.6, 0.35, 0, TAU);
  ctx.fill();
  ctx.restore();
  drawHat(ctx, rig, look, -30, 14);
  ctx.restore();

  armored(rig.frontArm, 5.9, near, false, false);
}

/* ------------------------------------------------------------------ */
/* Cetus                                                               */
/* ------------------------------------------------------------------ */

function drawWhale(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hide, accent } = look;
  const t = rig.time;
  const belly = mixHex(hide, '#d9fff0', 0.72);
  const crease = mixHex(hide, '#d9fff0', 0.3);
  const dark = darken(hide, 0.4);
  const near: TubeStyle = { base: hide, shadow: dark, gloss: 0.3 };
  const far: TubeStyle = { base: darken(hide, 0.28), shadow: darken(hide, 0.5) };

  // Heavy tail with a slow fluke beat
  const beat = Math.sin(t * 2.7);
  const tail: Tube = {
    pts: limbPoints(
      {
        a: { x: rig.hip.x - 6, y: rig.hip.y - 2 },
        b: { x: rig.hip.x - 25, y: rig.hip.y + 9 + beat * 2 },
        c: { x: rig.hip.x - 37 + rig.sway * 5, y: rig.hip.y - 9 + beat * 6 + rig.lift * 9 },
      },
      9,
      1.2
    ),
    width: (w) => lerp(10, 3.2, w),
    fur: 0,
    seed: 1,
  };
  ctx.save();
  ctx.translate(tail.pts[9].x, tail.pts[9].y);
  ctx.rotate(-0.55 + beat * 0.24);
  const fluke = shape((p) => {
    p.moveTo(3, 4);
    p.bezierCurveTo(5, -5, 14, -10, 17, -18);
    p.bezierCurveTo(8, -19, 1, -13, -1, -7);
    p.bezierCurveTo(-5, -13, -13, -16, -20, -12);
    p.bezierCurveTo(-15, -5, -8, 2, -2, 5);
  });
  solid(ctx, fluke, hide, { color: dark, dx: 2.5, dy: -2 });
  ctx.restore();
  drawLimb(ctx, tail, far);

  drawPaddleFoot(ctx, rig.backLeg, darken(hide, 0.28));
  drawLimb(ctx, limbTube(rig.backLeg, 9, 7.8, 6.6, 0, 1), far);
  drawHand(ctx, rig.backArm, darken(hide, 0.28), 5, rig.fists);
  drawLimb(ctx, limbTube(rig.backArm, 8, 7.2, 5.8, 0, 1), far);
  drawPaddleFoot(ctx, rig.frontLeg, hide);
  const leg = limbTube(rig.frontLeg, 10, 8.4, 7, 0, 1);
  const widths = [12, 18, 19, 17.5, 13];
  const torso = torsoTube(rig, widths, 0, 3);
  const legPath = tubePath(leg);
  const torsoPath = tubePath(torso);
  ink(ctx, legPath);
  ink(ctx, torsoPath);
  fillTube(ctx, leg, legPath, near);
  fillTube(ctx, torso, torsoPath, near);
  ctx.save();
  ctx.clip(torsoPath);
  inTorso(ctx, rig, () => {
    ctx.fillStyle = tint(belly);
    ctx.beginPath();
    ctx.ellipse(14, -15, 12.5, 24, 0.08, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 5; i++) line(ctx, [4, -29 + i * 7, 13, -27 + i * 7, 24, -30 + i * 7], 1.1, crease);
  });
  ctx.restore();
  if (look.outfitId !== 'outfit_none' && look.outfitId !== 'outfit_hoodie') drawOutfit(ctx, rig, look, widths);
  else {
    // Emerald current vents along the flank
    inTorso(ctx, rig, () => {
      for (let i = 0; i < 3; i++) {
        const on = 0.45 + Math.sin(t * 3.4 - i * 1.1) * 0.45;
        line(ctx, [-12, -28 + i * 9, -4, -25 + i * 9], 4.4);
        ctx.globalAlpha = 0.45 + on * 0.55;
        line(ctx, [-12, -28 + i * 9, -4, -25 + i * 9], 2.2, tint(lighten(accent, on * 0.5)));
        ctx.globalAlpha = 1;
      }
    });
  }
  drawScarf(ctx, rig, look, 14);

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y);
  ctx.rotate(rig.headTilt);
  // Blowhole spout on a lazy loop
  const sp = (t % 3.6) / 1.1;
  if (sp < 1) {
    const h = Math.sin(sp * Math.PI) * 19;
    for (const s of [-1, 1]) {
      line(ctx, [-3, -20, -3 + s * 2, -24 - h, -3 + s * (5 + h * 0.4), -17 - h * 0.7], 4.4, 'rgba(56,160,235,0.55)');
      line(ctx, [-3, -20, -3 + s * 2, -24 - h, -3 + s * (5 + h * 0.4), -17 - h * 0.7], 2, '#e0f2fe');
    }
  }
  const head = shape((p) => {
    p.moveTo(-20, 10);
    p.bezierCurveTo(-24, -10, -12, -23, 4, -22);
    p.bezierCurveTo(20, -21, 29, -10, 28, 1);
    p.bezierCurveTo(27, 14, 14, 20, 0, 19);
    p.bezierCurveTo(-11, 19, -18, 17, -20, 10);
  });
  solid(ctx, head, hide, { color: dark, dx: 5, dy: -2 });
  ctx.save();
  ctx.clip(head);
  const open = rig.mood === 'chill' ? 0 : 2.5;
  const jaw = shape((p) => {
    p.moveTo(-9, 4);
    p.bezierCurveTo(2, 11 + open, 18, 8 + open, 30, 1 + open);
    p.lineTo(30, 26);
    p.lineTo(-13, 26);
  });
  if (open) {
    ctx.fillStyle = '#4c1130';
    ctx.fillRect(-6, 1, 36, 11);
  }
  ctx.fillStyle = tint(belly);
  ctx.fill(jaw);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.stroke(jaw);
  for (let i = 0; i < 4; i++) line(ctx, [-3 + i * 6, 11 + open, 0 + i * 6, 15, 2 + i * 5.4, 20], 1.1, crease);
  // Glassy facets catch the light like the emerald original
  for (const [x, y, rx, ry, a, o] of [[13, -15, 8, 2.4, 0.4, 0.55], [-11, -13, 6.4, 2, -0.7, 0.38], [-15, 3, 2, 6, 0.1, 0.3], [23, -6, 1.6, 4, -0.3, 0.45]]) {
    ctx.fillStyle = `rgba(190,255,226,${o})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  const eye: EyeOpts = { lid: 0.26, look: gaze(rig), blink: blinkAmount(t, 1.9), lidColor: darken(hide, 0.14), mood: rig.mood, iris: accent, pupil: 0.55 };
  drawEye(ctx, 3, -4, 4.3, 4.3, eye);
  drawEye(ctx, 19.5, -5, 3.4, 4, eye);
  line(ctx, [-3, -11, 3, -13, 8, -10], 2.2);
  line(ctx, [15.5, -10.4, 20, -13, 24, -10.4], 2.1);
  ctx.fillStyle = tint(lighten(accent, 0.2));
  for (const [x, y] of [[-12, -9], [-14.5, -3], [-9, -14]]) {
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, TAU);
    ctx.fill();
  }
  drawHat(ctx, rig, look, -20, 19);
  ctx.restore();

  drawHand(ctx, rig.frontArm, hide, 5.8, rig.fists);
  drawLimb(ctx, limbTube(rig.frontArm, 8.8, 7.8, 6.2, 0, 1), near);
}

/* ------------------------------------------------------------------ */
/* Blub                                                                */
/* ------------------------------------------------------------------ */

function drawFin(ctx: Ctx, pts: [number, number][], color: string, root: Pt): void {
  const path = shape((p) => {
    p.moveTo(root.x, root.y);
    pts.forEach(([x, y], i) => {
      p.lineTo(x, y);
      const n = pts[i + 1];
      if (n) p.lineTo(lerp(lerp(x, n[0], 0.5), root.x, 0.2), lerp(lerp(y, n[1], 0.5), root.y, 0.2));
    });
  });
  solid(ctx, path, color, { color: darken(color, 0.3), dx: 2, dy: -1.5 }, 1.8);
  for (const [x, y] of pts) line(ctx, [lerp(root.x, x, 0.35), lerp(root.y, y, 0.35), lerp(root.x, x, 0.88), lerp(root.y, y, 0.88)], 1, darken(color, 0.4));
}

function drawFish(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { fur: hide, secondary: finColor, accent } = look;
  const t = rig.time;
  const dark = darken(hide, 0.32);
  const near: TubeStyle = { base: hide, shadow: dark, gloss: 0.38 };
  const far: TubeStyle = { base: darken(hide, 0.24), shadow: darken(hide, 0.44) };

  const wag = Math.sin(t * 7) * 4;
  const hx = rig.hip.x - 9;
  const hy = rig.hip.y - 6;
  drawFin(
    ctx,
    [
      [hx - 20 + rig.sway * 5, hy - 13 + wag + rig.lift * 5],
      [hx - 25 + rig.sway * 6, hy - 2 + wag * 0.7 + rig.lift * 6],
      [hx - 20 + rig.sway * 5, hy + 11 + wag + rig.lift * 5],
    ],
    finColor,
    { x: hx, y: hy }
  );
  drawPaddleFoot(ctx, rig.backLeg, darken(finColor, 0.28));
  drawLimb(ctx, limbTube(rig.backLeg, 6, 4.8, 4.4, 0, 1), far);
  drawHand(ctx, rig.backArm, darken(hide, 0.24), 4.4, rig.fists);
  drawLimb(ctx, limbTube(rig.backArm, 5, 4.4, 4, 0, 1), far);
  drawPaddleFoot(ctx, rig.frontLeg, finColor);
  drawLimb(ctx, limbTube(rig.frontLeg, 6.6, 5.2, 4.6, 0, 1), near);
  const widths = [8, 12, 13.5, 12.5, 9];
  const torso = torsoTube(rig, widths, 0, 2.5);
  const torsoPath = tubePath(torso);
  ink(ctx, torsoPath);
  fillTube(ctx, torso, torsoPath, near);
  const scales = (path: Path2D, ox: number, oy: number, w: number, h: number) => {
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = tint(darken(hide, 0.2));
    ctx.lineWidth = 1;
    for (let r = 0; r * 5.4 < h; r++) {
      for (let c = 0; c * 6.4 < w; c++) {
        ctx.beginPath();
        ctx.arc(ox + c * 6.4 + (r % 2) * 3.2, oy + r * 5.4, 3.2, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  scales(torsoPath, rig.shoulder.x - 18, rig.shoulder.y, 22, 44);
  if (look.outfitId !== 'outfit_none' && look.outfitId !== 'outfit_hoodie') drawOutfit(ctx, rig, look, widths);
  else {
    ctx.save();
    ctx.clip(torsoPath);
    inTorso(ctx, rig, () => {
      ctx.fillStyle = tint('#e6f1fb');
      ctx.beginPath();
      ctx.ellipse(12, -13, 9, 21, 0.05, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }
  drawScarf(ctx, rig, look, 10);

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y + 1);
  ctx.rotate(rig.headTilt + Math.sin(t * 3.2) * 0.025);
  const f = Math.sin(t * 6) * 1.4;
  drawFin(
    ctx,
    [
      [-19 + rig.sway * 7, -21 + f + rig.lift * 3],
      [-8 + rig.sway * 8, -32 + f + rig.lift * 3],
      [4 + rig.sway * 7, -33 - f + rig.lift * 3],
    ],
    finColor,
    { x: -2, y: -10 }
  );
  const head = shape((p) => {
    p.moveTo(-20, 1);
    p.bezierCurveTo(-19, -16, -4, -21, 6, -18);
    p.bezierCurveTo(18, -15, 24, -3, 23, 5);
    p.bezierCurveTo(22, 14, 10, 19, -1, 18);
    p.bezierCurveTo(-12, 17, -20, 12, -20, 1);
  });
  solid(ctx, head, hide, { color: dark, dx: 5, dy: -2 });
  scales(head, -20, -9, 16, 26);
  ctx.save();
  ctx.clip(head);
  ctx.fillStyle = tint('#e6f1fb');
  ctx.beginPath();
  ctx.moveTo(-8, 22);
  ctx.quadraticCurveTo(-4, 7, 10, 7);
  ctx.lineTo(28, 7);
  ctx.lineTo(28, 22);
  ctx.fill();
  ctx.restore();
  line(ctx, [-6, -6, -11.5, 3, -6, 12], 2);
  const flap = Math.sin(t * 8) * 3;
  drawFin(ctx, [[-19, 3 + flap], [-21, 9 + flap], [-16, 14 + flap * 0.6]], finColor, { x: -8, y: 6 });

  // Rubbery lips
  if (rig.mood === 'chill' || rig.mood === 'effort') {
    const pout = Math.max(0, Math.sin(t * 2.4)) * 1.3;
    const lower = shape((p) => {
      p.moveTo(1, 7.4);
      p.bezierCurveTo(8, 11, 18, 11, 26 + pout, 6.6);
      p.bezierCurveTo(27 + pout, 13, 14, 15.6, 7, 13.6);
      p.bezierCurveTo(3, 12.6, 0, 10.4, 1, 7.4);
    });
    solid(ctx, lower, accent, { color: darken(accent, 0.3), dx: 0.6, dy: -1.3 }, 1.5);
    const upper = shape((p) => {
      p.moveTo(0.4, 7.6);
      p.bezierCurveTo(4, 3.4, 10, 5.4, 14, 5);
      p.bezierCurveTo(18, 2.4, 26 + pout, 2.4, 27.4 + pout, 6);
      p.bezierCurveTo(20, 9.8, 9, 10, 0.4, 7.6);
    });
    solid(ctx, upper, accent, { color: darken(accent, 0.22), dx: 0.6, dy: -1 }, 1.5);
  } else drawMouth(ctx, 14, 7, 5.4, rig.mood, t);

  // Bulging, not-quite-aligned eyes
  const lk = gaze(rig);
  const base: EyeOpts = { lid: 0.34, look: lk, blink: blinkAmount(t, 0.4), lidColor: hide, mood: rig.mood, pupil: 0.56 };
  if (rig.mood === 'chill' || rig.mood === 'effort') {
    solid(ctx, ellipsePath(3, -8, 9, 9.6), hide, { color: dark, dx: 1.5, dy: -1 }, 1.4);
    solid(ctx, ellipsePath(17, -8.6, 7.8, 8.8), hide, { color: dark, dx: 1.5, dy: -1 }, 1.4);
  }
  drawEye(ctx, 3.4, -8, 7.4, 8, base);
  drawEye(ctx, 17.4, -8.6, 6.4, 7.4, { ...base, look: { x: lk.x * 0.5 + 0.3, y: lk.y + 0.3 }, blink: blinkAmount(t, 0.34) });

  for (let i = 0; i < 3; i++) {
    const p = (t * 0.45 + i / 3) % 1;
    const bx = 27 + Math.sin(t * 3 + i * 2) * 3 + i * 2;
    ctx.strokeStyle = `rgba(186,230,253,${0.95 * (1 - p)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(bx, 3 - p * 34, 1.6 + i * 0.8 + p * 1.6, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - p)})`;
    ctx.beginPath();
    ctx.arc(bx + 0.8, 2.2 - p * 34, 0.6, 0, TAU);
    ctx.fill();
  }
  drawHat(ctx, rig, look, -19, 16);
  ctx.restore();

  drawHand(ctx, rig.frontArm, hide, 5, rig.fists);
  drawLimb(ctx, limbTube(rig.frontArm, 5.6, 4.9, 4.4, 0, 1), near);
}

/* ------------------------------------------------------------------ */
/* NODE-X                                                              */
/* ------------------------------------------------------------------ */

function drawRobot(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  const { secondary: shell, fur: frame, accent } = look;
  const t = rig.time;

  const limb = (l: Limb, w: number, isLeg: boolean, back: boolean) => {
    const plate = back ? darken(shell, 0.34) : shell;
    const under = back ? darken(frame, 0.35) : frame;
    // Exposed piston frame, then armour plates over each half
    drawLimb(ctx, limbTube(l, w * 0.55, w * 0.5, w * 0.5, 0, 1), { base: under, shadow: darken(under, 0.4), gloss: 0.35 });
    const part = (p: Pt, q: Pt, from: number, to: number, w0: number, w1: number) => {
      const a = { x: lerp(p.x, q.x, from), y: lerp(p.y, q.y, from) };
      const b = { x: lerp(p.x, q.x, to), y: lerp(p.y, q.y, to) };
      drawLimb(
        ctx,
        { pts: limbPoints({ a, b: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, c: b }, 4, 1), width: (u) => lerp(w0, w1, u), fur: 0, seed: 1 },
        { base: plate, shadow: darken(plate, 0.36), gloss: back ? 0.2 : 0.75 }
      );
      line(ctx, [lerp(a.x, b.x, 0.2), lerp(a.y, b.y, 0.2), lerp(a.x, b.x, 0.62), lerp(a.y, b.y, 0.62)], 1.3, tint(accent));
    };
    part(l.a, l.b, 0.05, 0.7, w, w * 0.84);
    part(l.b, l.c, 0.28, 0.86, w * 0.84, w);
    solid(ctx, ellipsePath(l.b.x, l.b.y, w * 0.62, w * 0.62), under, { color: darken(under, 0.4), dx: 1, dy: -1 }, 1.5);
    ctx.fillStyle = tint(accent);
    ctx.beginPath();
    ctx.arc(l.b.x, l.b.y, w * 0.24, 0, TAU);
    ctx.fill();
    if (isLeg) {
      ctx.save();
      ctx.translate(l.c.x, l.c.y);
      ctx.rotate(footAngle(l));
      const boot = shape((p) => {
        p.moveTo(-7, 5.6);
        p.lineTo(-7, -3);
        p.lineTo(5, -4);
        p.lineTo(14, 0.6);
        p.lineTo(15, 5.6);
      });
      solid(ctx, boot, plate, { color: darken(plate, 0.36), dx: 2, dy: -2 }, 1.9);
      line(ctx, [-5, 3, 13, 3], 1.4, tint(accent));
      ctx.restore();
    } else drawHand(ctx, l, under, w * 0.82, rig.fists);
  };

  limb(rig.backLeg, 6.8, true, true);
  limb(rig.backArm, 5.6, false, true);

  // Hologram telemetry ring, back half
  const ring = (from: number) => {
    ctx.save();
    ctx.translate(rig.shoulder.x, rig.shoulder.y + 12);
    ctx.rotate(-0.16 + Math.sin(t) * 0.05);
    ctx.setLineDash([13, 4, 3, 4]);
    ctx.lineDashOffset = -t * 26;
    ctx.strokeStyle = accent;
    ctx.globalAlpha *= 0.22;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 7, 0, from, from + Math.PI);
    ctx.stroke();
    ctx.globalAlpha *= 3.8;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };
  ring(Math.PI);

  limb(rig.frontLeg, 7.4, true, false);
  inTorso(ctx, rig, () => {
    solid(ctx, shape((p) => p.roundRect(-9, -9, 19, 13, 4)), frame, { color: darken(frame, 0.4), dx: 3, dy: -1 });
    const chest = shape((p) => {
      p.moveTo(-14, -34);
      p.quadraticCurveTo(1, -40, 16, -34);
      p.lineTo(18, -21);
      p.lineTo(11, -8);
      p.lineTo(-9, -8);
      p.lineTo(-16, -21);
    });
    solid(ctx, chest, shell, { color: darken(shell, 0.34), dx: 7, dy: -1 });
    line(ctx, [-9, -30, -5, -11], 1.2, darken(shell, 0.45));
    line(ctx, [14, -30, 9, -11], 1.2, darken(shell, 0.45));
    const pulse = 0.5 + Math.sin(t * 4.4) * 0.5;
    solid(ctx, ellipsePath(3, -22, 6.6, 6.6), '#0b1424', undefined, 1.5);
    ctx.fillStyle = tint(accent);
    ctx.globalAlpha *= 0.55 + pulse * 0.45;
    ctx.beginPath();
    ctx.arc(3, -22, 4 + pulse, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3, -22, 1.9, 0, TAU);
    ctx.fill();
  });
  ring(0);
  drawScarf(ctx, rig, look, 9);

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y);
  ctx.rotate(rig.headTilt);
  ctx.fillStyle = tint(darken(frame, 0.2));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-5, 12, 11, 10, 2);
  ctx.stroke();
  ctx.fill();
  // Antenna whips with movement
  const ax = -13 + rig.sway * 9;
  const ay = -34 + Math.abs(rig.sway) * 4 + rig.lift * 3;
  line(ctx, [-11, -17, -12, -26, ax, ay], 3.6);
  line(ctx, [-11, -17, -12, -26, ax, ay], 1.5, shell);
  solid(ctx, ellipsePath(ax, ay, 2.8, 2.8), Math.sin(t * 5) > -0.2 ? accent : darken(accent, 0.55), undefined, 1.5);

  const caseShape = shape((p) => p.roundRect(-20, -19, 43, 36, 10));
  solid(ctx, caseShape, lighten(shell, 0.3), { color: darken(shell, 0.26), dx: 5.5, dy: -2.5 });
  // Side dial from the crew's arcade robot
  solid(ctx, ellipsePath(-19, -1, 5.4, 9.4), shell, { color: darken(shell, 0.4), dx: 1.8, dy: -1 });
  solid(ctx, ellipsePath(-20, -1, 2.6, 5), darken(shell, 0.2), undefined, 1.2);
  const screen = shape((p) => p.roundRect(-10, -14, 30, 26, 7));
  solid(ctx, screen, '#060910', undefined, 1.8);
  ctx.save();
  ctx.clip(screen);
  const g = ctx.createRadialGradient(6, -1, 2, 6, -1, 20);
  g.addColorStop(0, 'rgba(56,189,248,0.26)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-10, -14, 30, 26);
  const lk = gaze(rig);
  const ex = lk.x * 2.4;
  const glow = lighten(accent, 0.62);
  const blink = blinkAmount(t, 0.9);
  ctx.shadowColor = accent;
  ctx.shadowBlur = 7;
  for (const cx of [0, 12]) {
    const x = cx + ex;
    if (rig.mood === 'ko' || rig.mood === 'hurt') {
      line(ctx, [x - 2.6, -5, x + 2.6, 1], 2.2, glow);
      line(ctx, [x + 2.6, -5, x - 2.6, 1], 2.2, glow);
    } else if (rig.mood === 'happy') {
      line(ctx, [x - 3.4, 0, x, -7.4, x + 3.4, 0], 2.6, glow);
    } else {
      const h = Math.max(1.4, (rig.mood === 'effort' ? 5 : 9.4) * (1 - blink));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.roundRect(x - 1.7, -2 + lk.y - h / 2, 3.4, h, 1.4);
      ctx.fill();
    }
  }
  if (rig.mood === 'happy') line(ctx, [2, 5, 6, 8.4, 10, 5], 2, glow);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = -14; y < 12; y += 2.6) ctx.fillRect(-10, y, 30, 0.9);
  ctx.fillStyle = 'rgba(160,220,255,0.16)';
  ctx.fillRect(-10, -14 + ((t * 17) % 34), 30, 2.4);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.moveTo(6, -14);
  ctx.lineTo(20, -14);
  ctx.lineTo(20, -3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  drawHat(ctx, rig, look, -20, 18);
  ctx.restore();

  limb(rig.frontArm, 6.2, false, false);
}

/* ------------------------------------------------------------------ */
/* Enemies                                                             */
/* ------------------------------------------------------------------ */

function drawCape(ctx: Ctx, rig: CharacterRig, color: string): void {
  const { shoulder: s, time: t } = rig;
  const at = (u: number, o: number): Pt => {
    const wave = Math.sin(t * 6.5 - u * 3.6 + o) * u * 5;
    return {
      x: s.x - 7 - u * (15 + -rig.sway * 24) + o * u * 17 + wave,
      y: s.y - 1 + u * 58 * (1 - Math.abs(rig.sway) * 0.32) + rig.lift * u * 20,
    };
  };
  const cape = shape((p) => {
    p.moveTo(s.x + 5, s.y - 2);
    for (let i = 1; i <= 7; i++) {
      const q = at(i / 7, 1);
      p.lineTo(q.x, q.y);
    }
    const end = at(1, 1);
    const far = at(1, -1);
    for (let i = 1; i <= 4; i++) {
      p.lineTo(lerp(end.x, far.x, (i - 0.5) / 4), lerp(end.y, far.y, (i - 0.5) / 4) - 6);
      p.lineTo(lerp(end.x, far.x, i / 4), lerp(end.y, far.y, i / 4));
    }
    for (let i = 7; i >= 0; i--) {
      const q = at(i / 7, -1);
      p.lineTo(q.x, q.y);
    }
  });
  solid(ctx, cape, color, { color: darken(color, 0.45), dx: 7, dy: 0 });
}

function drawBoot(ctx: Ctx, l: Limb, color: string, trim: string): void {
  ctx.save();
  ctx.translate(l.c.x, l.c.y);
  ctx.rotate(footAngle(l));
  const boot = shape((p) => {
    p.moveTo(-6.4, -7);
    p.lineTo(5, -7);
    p.quadraticCurveTo(6, -1.4, 11, -0.6);
    p.quadraticCurveTo(15, 0.6, 14, 5.6);
    p.lineTo(-7, 5.6);
  });
  solid(ctx, boot, color, { color: darken(color, 0.4), dx: 1.8, dy: -2 }, 1.8);
  line(ctx, [-6, 4.4, 13, 4.4], 1.8, tint(trim));
  ctx.restore();
}

function drawBean(ctx: Ctx, rig: CharacterRig, look: FoeLook): void {
  const { body, accent, boss } = look;
  const t = rig.time;
  const suit = mixHex(body, '#141a2e', 0.62);
  const near: TubeStyle = { base: suit, shadow: darken(suit, 0.45), gloss: 0.16 };
  const far: TubeStyle = { base: darken(suit, 0.35), shadow: darken(suit, 0.6) };
  if (boss) drawCape(ctx, rig, mixHex(body, '#1e1b4b', 0.5));

  drawBoot(ctx, rig.backLeg, '#141a2a', darken(accent, 0.4));
  drawLimb(ctx, limbTube(rig.backLeg, 6.6, 5.6, 5, 0, 1), far);
  drawHand(ctx, rig.backArm, darken(accent, 0.35), 4, true);
  drawLimb(ctx, limbTube(rig.backArm, 5.6, 5, 4.4, 0, 1), far);
  drawBoot(ctx, rig.frontLeg, '#1c2438', accent);
  drawLimb(ctx, limbTube(rig.frontLeg, 7.2, 6, 5.4, 0, 1), near);

  const torso = torsoTube(rig, [9, 13.5, 11.5, 9.5, 9], 0, 0.5);
  const path = tubePath(torso);
  ink(ctx, path);
  fillTube(ctx, torso, path, near);
  ctx.save();
  ctx.clip(path);
  inTorso(ctx, rig, () => {
    // Shirt, tie and shoulder holster
    ctx.fillStyle = tint('#e2e8f0');
    ctx.beginPath();
    ctx.moveTo(-1, -40);
    ctx.lineTo(15, -40);
    ctx.lineTo(6.6, -17);
    ctx.fill();
    line(ctx, [7, -36, 6.8, -20], 3.4, tint(body));
    line(ctx, [-13, -31, 7, -12], 2.8, '#090d18');
    ctx.fillStyle = '#090d18';
    ctx.fillRect(-18, -6, 40, 5);
    ctx.fillStyle = tint(accent);
    ctx.fillRect(3, -6, 6, 5);
    if (boss) {
      ctx.fillStyle = tint('#fde68a');
      ctx.beginPath();
      ctx.arc(6.4, -14, 3 + Math.sin(t * 6) * 0.6, 0, TAU);
      ctx.fill();
    }
  });
  ctx.restore();
  if (boss) {
    for (const s of [-1, 1]) {
      const pad = shape((p) => {
        p.moveTo(rig.shoulder.x + s * 7, rig.shoulder.y + 8);
        p.quadraticCurveTo(rig.shoulder.x + s * 20, rig.shoulder.y + 6, rig.shoulder.x + s * 21, rig.shoulder.y - 9);
        p.quadraticCurveTo(rig.shoulder.x + s * 10, rig.shoulder.y - 7, rig.shoulder.x + s * 5, rig.shoulder.y - 1);
      });
      solid(ctx, pad, '#334155', { color: '#1e293b', dx: 2, dy: -2 });
      line(ctx, [rig.shoulder.x + s * 9, rig.shoulder.y + 5, rig.shoulder.x + s * 17, rig.shoulder.y + 2, rig.shoulder.x + s * 19, rig.shoulder.y - 5], 1.6, tint(accent));
    }
  }

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y + 1);
  ctx.rotate(rig.headTilt);
  // Tall glossy bean head
  const bean = shape((p) => {
    p.moveTo(-14, 12);
    p.bezierCurveTo(-18, -4, -14, -23, 2, -23);
    p.bezierCurveTo(16, -23, 18, -8, 16, 2);
    p.bezierCurveTo(15, 13, 8, 18, -1, 18);
    p.quadraticCurveTo(-11, 18, -14, 12);
  });
  const skin = mixHex(body, '#4a2c22', 0.55);
  solid(ctx, bean, skin, { color: darken(skin, 0.42), dx: 5.5, dy: -1.5 });
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.beginPath();
  ctx.ellipse(8, -15, 3.8, 2, 0.5, 0, TAU);
  ctx.fill();
  if (boss) {
    const crown = shape((p) => {
      p.moveTo(-14, -11);
      p.lineTo(-16, -29);
      p.lineTo(-7, -20);
      p.lineTo(1, -34);
      p.lineTo(8, -20);
      p.lineTo(17, -29);
      p.lineTo(16, -11);
    });
    solid(ctx, crown, '#fbbf24', { color: '#b45309', dx: 6, dy: -1 });
    solid(ctx, ellipsePath(1.5, -18, 2.8, 3.4), '#f43f5e', undefined, 1.2);
  } else {
    ctx.save();
    ctx.translate(0, -20);
    ctx.scale(0.84, 0.84);
    drawHeadband(ctx, rig, accent);
    ctx.restore();
  }
  if (rig.mood === 'hurt' || rig.mood === 'ko') {
    const eye: EyeOpts = { look: { x: 0, y: 0 }, blink: 0, lidColor: skin, mood: rig.mood };
    drawEye(ctx, 2, -3, 4, 4, eye);
    drawEye(ctx, 12, -3, 3.4, 4, eye);
  } else {
    const shades = shape((p) => {
      p.moveTo(-4, -7.4);
      p.lineTo(17, -8);
      p.lineTo(16, -1.6);
      p.quadraticCurveTo(12, 1.4, 8.8, -3.4);
      p.quadraticCurveTo(4, 2.6, -2.6, -1.4);
    });
    line(ctx, [-14, -6, -3, -6.4], 2);
    solid(ctx, shades, '#05070f', undefined, 1);
    line(ctx, [0, -5.4, 4, -5.6], 1.5, '#cbd5e1');
    ctx.globalAlpha *= 0.55 + Math.sin(t * 5) * 0.35;
    line(ctx, [10.6, -4.4, 14, -4.6], 1.9, boss ? '#fbbf24' : '#f43f5e');
    ctx.globalAlpha /= 0.55 + Math.sin(t * 5) * 0.35;
  }
  if (rig.mood === 'chill') line(ctx, [3, 8.6, 8, 5.6, 12.5, 7.6], 1.9);
  else drawMouth(ctx, 7.6, 7.4, 4.6, rig.mood, t);
  ctx.restore();

  drawHand(ctx, rig.frontArm, accent, 4.6, true);
  drawLimb(ctx, limbTube(rig.frontArm, 6.2, 5.4, 4.8, 0, 1), near);
}

function drawImposter(ctx: Ctx, rig: CharacterRig, look: FoeLook): void {
  const { body, accent, boss } = look;
  const t = rig.time;
  const near: TubeStyle = { base: body, shadow: darken(body, 0.46), gloss: 0.32 };
  const far: TubeStyle = { base: darken(body, 0.34), shadow: darken(body, 0.58) };
  if (boss) drawCape(ctx, rig, darken(body, 0.5));
  drawBackpack(ctx, rig, darken(body, 0.2), '#38bdf8');

  const suitLimb = (l: Limb, w: number, style: TubeStyle, isLeg: boolean, back: boolean) => {
    if (isLeg) drawBoot(ctx, l, back ? '#1b2234' : '#2a344c', back ? darken(accent, 0.35) : accent);
    else drawHand(ctx, l, back ? '#1b2234' : '#334155', w * 0.76, true);
    const tube = limbTube(l, w, w * 0.92, w * 0.86, 0, 1);
    drawLimb(ctx, tube, style);
    // Pressure-suit joint rings
    for (const i of [4.4, 5.6]) {
      const p = tubePoint(tube, i, tube.width(i / 10) * 0.96);
      const q = tubePoint(tube, i, -tube.width(i / 10) * 0.96);
      line(ctx, [p.x, p.y, q.x, q.y], 1.2, darken(style.base, 0.5));
    }
  };

  suitLimb(rig.backLeg, 7.4, far, true, true);
  suitLimb(rig.backArm, 6.2, far, false, true);
  suitLimb(rig.frontLeg, 8, near, true, false);
  const torso = torsoTube(rig, [11, 15, 15, 14, 11.5], 0, 2);
  const path = tubePath(torso);
  ink(ctx, path);
  fillTube(ctx, torso, path, near);
  ctx.save();
  ctx.clip(path);
  inTorso(ctx, rig, () => {
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(-20, -6, 44, 5);
    ctx.fillStyle = tint(accent);
    for (let x = -20; x < 24; x += 8) ctx.fillRect(x, -6, 4, 5);
    ctx.fillStyle = '#0b1220';
    ctx.beginPath();
    ctx.roundRect(-3, -26, 16, 12, 3);
    ctx.fill();
    ctx.fillStyle = Math.sin(t * 7) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.fillRect(0, -23, 4, 3);
    // Heart-rate trace on the chest monitor
    line(ctx, [5.4, -19, 7, -19, 8.2, -23, 9.6, -16.6, 11, -19], 1, '#4ade80');
  });
  ctx.restore();

  ctx.save();
  ctx.translate(rig.head.x, rig.head.y + 2);
  ctx.rotate(rig.headTilt);
  if (boss) {
    for (const s of [-1, 1]) {
      const horn = shape((p) => {
        p.moveTo(s * 6, -15);
        p.quadraticCurveTo(s * 20, -19, s * 21, -35);
        p.quadraticCurveTo(s * 28, -17, s * 15, -7);
      });
      solid(ctx, horn, '#fbbf24', { color: '#b45309', dx: 2, dy: -2 });
    }
  }
  const helm = shape((p) => p.roundRect(-18, -20, 36, 38, 16));
  solid(ctx, helm, body, { color: darken(body, 0.46), dx: 6, dy: -2 });
  const visor = shape((p) => p.roundRect(-5, -11, 26, 18, 8));
  const g = ctx.createLinearGradient(-5, -11, 18, 8);
  g.addColorStop(0, '#0b2b46');
  g.addColorStop(0.55, '#38a5dd');
  g.addColorStop(1, '#d5f3ff');
  solid(ctx, visor, g);
  ctx.save();
  ctx.clip(visor);
  const lk = gaze(rig);
  const blink = blinkAmount(t, 2.6);
  if (rig.mood === 'hurt' || rig.mood === 'ko') {
    line(ctx, [2, -5, 6, 0], 2, '#fee2e2');
    line(ctx, [6, -5, 2, 0], 2, '#fee2e2');
    line(ctx, [11, -5, 15, 0], 2, '#fee2e2');
    line(ctx, [15, -5, 11, 0], 2, '#fee2e2');
  } else {
    // Slitted eyes lurking behind the glass
    ctx.fillStyle = '#ff3b4e';
    ctx.shadowColor = '#ff3b4e';
    ctx.shadowBlur = 6;
    for (const s of [0, 1]) {
      const x = 4 + s * 9 + lk.x * 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 3, -5 + (s ? 2.6 : 0));
      ctx.lineTo(x + 3, -5 + (s ? 0 : 2.6));
      ctx.lineTo(x + 2, 0.8 - blink * 3);
      ctx.lineTo(x - 2, 0.8 - blink * 3);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(12, -7.6, 6, 1.5, 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (rig.mood === 'effort') {
    // The helmet jaw splits open mid-attack
    const maw = shape((p) => {
      p.moveTo(-3, 9.4);
      p.quadraticCurveTo(8, 7.4, 17, 9);
      p.quadraticCurveTo(12, 19, 5, 18);
      p.quadraticCurveTo(-1, 17, -3, 9.4);
    });
    solid(ctx, maw, '#3b0a18', undefined, 1.5);
    ctx.fillStyle = '#fefce8';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(-1.4 + i * 3.4, 9);
      ctx.lineTo(0.2 + i * 3.4, 12.8);
      ctx.lineTo(1.8 + i * 3.4, 8.8);
    }
    ctx.fill();
  } else {
    for (let i = 0; i < 3; i++) line(ctx, [3 + i * 4, 10.6, 3 + i * 4, 14], 1.7);
  }
  ctx.restore();

  suitLimb(rig.frontArm, 6.8, near, false, false);
}

/* ------------------------------------------------------------------ */
/* Entry points                                                        */
/* ------------------------------------------------------------------ */

const HERO_PAINTERS: Record<HeroSpecies, (ctx: Ctx, rig: CharacterRig, look: HeroLook) => void> = {
  yeti: drawYeti,
  walrus: drawWalrus,
  squid: drawSquid,
  droplet: drawDroplet,
  shell: drawShellHero,
  whale: drawWhale,
  fish: drawFish,
  robot: drawRobot,
};

export function drawHeroArt(ctx: Ctx, rig: CharacterRig, look: HeroLook): void {
  flashing = rig.flash;
  ctx.save();
  HERO_PAINTERS[look.species](ctx, rig, look);
  ctx.restore();
  flashing = false;
}

export function drawFoeArt(ctx: Ctx, rig: CharacterRig, look: FoeLook): void {
  flashing = rig.flash;
  ctx.save();
  if (look.kind === 'imposter') drawImposter(ctx, rig, look);
  else drawBean(ctx, rig, look);
  ctx.restore();
  flashing = false;
}
