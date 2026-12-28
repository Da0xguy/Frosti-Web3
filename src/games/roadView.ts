import type { LevelThemeSpec } from '../types';
import { blend, css, drawScenery, hash, rgb, worldSet, type SceneryKind } from '../lib/sceneryKit';
import { drawCrowd } from '../lib/people';
import { shine, shot, skyMirror } from '../lib/surface';
import { drawStageBackdrop } from '../lib/stageBackdrops';
import { VIEW_H, VIEW_W, clamp, type RaceView } from './engine';
import { LANES, bendAt, hillAt, roadAt, type RaceTrack } from './raceTracks';

import type { RoadWorld } from '../solid/road';

type Ctx = CanvasRenderingContext2D;

/** Width of one lane in the same units as distance. */
export const LANE_W = 96;
const SEG = 40;
const FAR = 3400;
const SCENERY_STEP = 130;

export interface Spot { x: number; y: number; /** Pixels per unit. */ k: number }
/** Something standing on the course, drawn in order of distance. */
export interface RoadItem { s: number; lane: number; up: number; draw: (ctx: Ctx, at: Spot) => void;
  /** Stands it in the solid world; true when nothing more needs painting on top. */
  solid?: (w: RoadWorld) => boolean }
/** Lane count and lane width, for courses that are not the four-lane circuits. */
export interface RoadShape { lanes: number; laneW: number }
export interface RoadSubject { s: number; lane: number; y: number; steer: number; boost: boolean; speed: number; /** 0..1 through a flip. */ flip?: number; turn?: number }

type Tone = [number, number, number];

/** Chase camera: draws a circuit from behind the player with bends, hills and scenery. */
export class RoadView {
  cam: RaceView = 'behind';
  /** Runners on foot: further back and higher, so the whole body stays in view. */
  onFoot = false;
  world: RoadWorld | null = null;
  private back = 240;
  private zoom = 520;
  private horizon = 228;
  private eye = 189;
  private roll = 0;
  /** Heading of the camera against the road, from steering and sliding. */
  private yaw = 0;
  private camX = 0;
  private camH = 0;
  private pitch = 0;
  private s = 0;
  private pace = 0;
  private mirror: CanvasPattern | null = null;
  private bend = { c: 0, m: 0 };
  private ready = false;
  private readonly cave: boolean;
  private readonly ground: [Tone, Tone];
  private readonly road: [Tone, Tone];
  private readonly haze: Tone;
  private readonly accent: Tone;

  private readonly half: number;
  private readonly mids: number[];
  private readonly lines: number[];

  constructor(private readonly track: RaceTrack, private readonly theme: LevelThemeSpec, private readonly shape: RoadShape = { lanes: LANES, laneW: LANE_W }) {
    this.half = (shape.lanes * shape.laneW) / 2;
    this.mids = Array.from({ length: shape.lanes }, (_, i) => i - (shape.lanes - 1) / 2);
    this.lines = Array.from({ length: shape.lanes - 1 }, (_, i) => i + 1 - shape.lanes / 2);
    this.cave = theme.id === 'ice_cave_tunnel';
    const g = rgb(theme.groundHex);
    const fog = rgb(theme.fogHex);
    const base = blend(g, fog, theme.isNight ? 0.3 : 0.08);
    this.ground = [base, blend(base, fog, 0.13)];
    const r = blend(rgb(theme.roadHex), fog, 0.5);
    this.road = [r, blend(r, fog, 0.12)];
    this.haze = blend(fog, rgb(theme.skyBotHex), 0.5);
    this.accent = rgb(theme.accentHex);
  }

  /** Lanes about to be hit, up to `to` along the road; heat runs 0..1. */
  hot: { lanes: number[]; to: number; heat: number } | null = null;

  /** Moves the camera at once, without a swoop through the driver. */
  use(cam: RaceView): void {
    if (this.cam === cam) return;
    this.cam = cam;
    this.ready = false;
  }

  private lapX(s: number): number {
    const l = this.track.length;
    return ((s % l) + l) % l;
  }

  /** Eases the camera after the player. Call once per frame or step. */
  follow(p: RoadSubject, dt: number): void {
    const ease = (rate: number) => (this.ready ? 1 - Math.exp(-rate * dt) : 1);
    const x = this.lapX(p.s);
    const hill = hillAt(this.track, x);
    this.s = p.s;
    this.pace = clamp(p.speed / 1300, 0, 1) * 0.6 + (p.boost ? 0.4 : 0);
    const boost = p.boost ? 1 : 0;
    // Faster means further back and a wider lens
    const u = clamp(p.speed / 620, 0, 1.2);
    this.yaw += (this.onFoot ? 0 : (p.steer * 0.07 + (p.turn ?? 0) * 0.12) - this.yaw) * ease(5);
    const bend = bendAt(this.track, x);
    this.bend = { c: bend.c, m: bend.m + this.yaw };
    // Each camera: eye height, horizon, distance back, zoom, how closely it tracks, and its lean
    const rig = this.cam === 'inside'
      // A flip throws the horizon down and back up
      ? { eye: 92, horizon: 262 + Math.sin((p.flip ?? 0) * Math.PI * 2) * 150, back: 96, zoom: 566 - u * 46 - boost * 60, side: 1, lift: 1, rate: 16, roll: 0.045 }
      : this.cam === 'sky'
        ? { eye: 760, horizon: -250, back: 610 + u * 26 + boost * 60, zoom: 636 - u * 26, side: 0.55, lift: 0.1, rate: 6, roll: 0.012 }
        : this.onFoot
          ? { eye: 246, horizon: 186, back: 336 + boost * 40, zoom: 512 - boost * 36, side: 0.7, lift: 0.4, rate: 7, roll: 0.018 }
          : { eye: 208, horizon: 206, back: 268 + u * 26 + boost * 46, zoom: 540 - u * 34 - boost * 48, side: 0.74, lift: 0.5, rate: 7, roll: 0.026 };
    this.eye = rig.eye;
    this.horizon = rig.horizon;
    this.camX += ((p.lane - (this.shape.lanes - 1) / 2) * this.shape.laneW * rig.side - this.camX) * ease(rig.rate);
    this.camH += (hill.h + (p.y - hill.h) * rig.lift - this.camH) * ease(rig.rate + 3);
    this.pitch += (hill.m * 0.72 - this.pitch) * ease(5);
    this.back += (rig.back - this.back) * ease(4);
    this.zoom += (rig.zoom - this.zoom) * ease(4);
    this.roll += ((p.steer + (p.turn ?? 0) * 0.8) * rig.roll - this.roll) * ease(6);
    this.ready = true;
  }

  /** `x` is measured from the middle of the road. */
  at(s: number, x: number, h: number): Spot | null {
    const d = s - this.s + this.back;
    if (d < 62) return null;
    const { c } = bendAt(this.track, this.lapX(s));
    const side = c - this.bend.c - this.bend.m * (s - this.s) + x - this.camX;
    const k = this.zoom / d;
    return { x: VIEW_W / 2 + side * k, y: this.horizon + (this.eye + this.camH + this.pitch * (s - this.s) - h) * k, k };
  }

  onLane(s: number, lane: number, up: number): Spot | null {
    return this.at(s, (lane - (this.shape.lanes - 1) / 2) * this.shape.laneW, up);
  }

  render(ctx: Ctx, t: number, lap: number, items: RoadItem[]): void {
    const { theme } = this;
    ctx.save();
    ctx.translate(VIEW_W / 2, 420);
    ctx.rotate(this.roll);
    ctx.scale(1.05, 1.05);
    ctx.translate(-VIEW_W / 2, -420);

    if (this.world?.ok && this.renderSolid(this.world, ctx, t, lap, items)) {
      this.drawRush(ctx, t);
      ctx.restore();
      return;
    }

    // Far scenery turns with the road
    const level = this.horizon + this.pitch * this.zoom;
    const z = 0.6;
    ctx.save();
    ctx.translate(-40, 0);
    ctx.scale(z, z);
    drawStageBackdrop(ctx, theme, 9000 + this.bend.m * 2600 + this.s * 0.03, (VIEW_W + 80) / z, (VIEW_H + 60) / z, Math.max(120, level) / z, t);
    ctx.restore();

    this.mirror = skyMirror(ctx, Math.max(60, level), VIEW_W);
    shot.rush = this.pace;
    shot.eye = { x: 0.5, y: clamp(level / VIEW_H, 0, 1) };
    this.drawCourse(ctx, t, lap, items);
    this.drawRush(ctx, t);
    ctx.restore();
  }

  private renderSolid(w: RoadWorld, ctx: Ctx, t: number, lap: number, items: RoadItem[]): boolean {
    const { track } = this;
    const { length } = track;
    const inZone = (s: number, kinds: string[]) => {
      const x = this.lapX(s);
      return track.zones.some((z) => kinds.includes(z.kind) && x >= z.x && x < z.x + z.w);
    };
    const gaps = lap >= 1 ? ['gap', 'crack'] : ['gap'];
    const ready = w.begin({
      ctx, t, s: this.s, back: this.back, zoom: this.zoom, horizon: this.horizon, eye: this.eye + this.camH, pitch: this.pitch, camX: this.camX,
      sky: this.cam === 'sky', half: this.half, laneW: this.shape.laneW, lanes: this.shape.lanes, length, hot: this.hot,
      lapX: (s) => this.lapX(s),
      curve: (s) => bendAt(track, this.lapX(s)).c, bendC: this.bend.c, bendM: this.bend.m, yaw: this.yaw,
      drift: (s) => bendAt(track, this.lapX(s)).c - this.bend.c - this.bend.m * (s - this.s),
      turn: (s) => bendAt(track, this.lapX(s)).m - (s === this.s ? 0 : this.bend.m),
      hill: (s) => hillAt(track, this.lapX(s)).h,
      road: (s) => roadAt(track, this.lapX(s)).h,
      bendAhead: (s) => bendAt(track, this.lapX(s + 260)).k,
      broken: lap >= 1,
      hole: (s) => inZone(s, gaps),
      ice: (s) => inZone(s, ['ice']),
      crack: (s) => lap < 1 && inZone(s, ['crack']),
      ramp: (s) => {
        const x = this.lapX(s);
        return track.ramps.some((r) => x >= r.x && x < r.x + r.w);
      },
    });
    if (!ready) return false;
    const rest = items.filter((it) => !it.solid?.(w)).sort((a, b) => b.s - a.s);
    w.finish();
    for (const it of rest) {
      const p = this.onLane(it.s, it.lane, it.up);
      if (!p || p.x < -400 || p.x > VIEW_W + 400) continue;
      ctx.globalAlpha = clamp((FAR - (it.s - this.s)) / 500, 0, 1) * clamp((it.s - this.s + this.back - 62) / 40, 0, 1);
      it.draw(ctx, p);
      ctx.globalAlpha = 1;
    }
    return true;
  }

  private drawCourse(ctx: Ctx, t: number, lap: number, items: RoadItem[]): void {
    const { track, theme } = this;
    const len = track.length;
    const first = Math.floor((this.s - this.back + 66) / SEG);
    const last = Math.floor((this.s + FAR) / SEG);
    const holes = track.zones.filter((z) => z.kind === 'gap' || (z.kind === 'crack' && lap >= 1));
    const holeAt = (s: number) => {
      const x = this.lapX(s);
      return holes.find((z) => x >= z.x && x < z.x + z.w);
    };
    const queue = [...items].sort((a, b) => b.s - a.s);
    const set = worldSet(theme);
    let q = 0;
    const fill = (tone: Tone, fog: number, a = 1) => css(blend(tone, this.haze, fog), a);
    const quad = (a: Spot, b: Spot, l: number, r: number, color: string | CanvasPattern) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.x + l * a.k, a.y + 1);
      ctx.lineTo(b.x + l * b.k, b.y);
      ctx.lineTo(b.x + r * b.k, b.y);
      ctx.lineTo(a.x + r * a.k, a.y + 1);
      ctx.closePath();
      ctx.fill();
    };

    // Strips of one colour go down as a single shape
    const strips = (a: Spot, b: Spot, from: number[], wide: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const l of from) {
        ctx.moveTo(a.x + l * a.k, a.y + 1);
        ctx.lineTo(b.x + l * b.k, b.y);
        ctx.lineTo(b.x + (l + wide) * b.k, b.y);
        ctx.lineTo(a.x + (l + wide) * a.k, a.y + 1);
      }
      ctx.fill();
    };
    const seams = this.lines.map((e) => e * this.shape.laneW - 3);

    for (let i = last; i >= first; i--) {
      const s0 = Math.max(i * SEG, this.s - this.back + 64);
      const s1 = (i + 1) * SEG;
      const x0 = this.lapX(s0);
      const x1 = this.lapX(s1);
      const near = clamp((s0 - this.s) / FAR, 0, 1);
      const fog = near ** 1.25 * 0.95;
      const land0 = this.at(s0, 0, hillAt(track, x0).h);
      const land1 = this.at(s1, 0, hillAt(track, x1).h);
      const a = this.at(s0, 0, roadAt(track, x0).h);
      const b = this.at(s1, 0, roadAt(track, x1 === 0 ? 0 : x1).h);
      if (!land0 || !land1 || !a || !b) continue;
      // The camera can sit behind the starting line, where i is below zero
      const band = (i >> 2) & 1;
      const hole = holeAt(s0 + SEG / 2);

      if (hole) {
        // The far wall of the crevasse shows until the near lip covers it
        if (!holeAt(s0 + SEG * 1.5)) {
          const deep = this.at(s1, 0, hillAt(track, x1).h - 620)!;
          const g = ctx.createLinearGradient(0, land1.y, 0, Math.min(VIEW_H + 80, deep.y));
          g.addColorStop(0, fill([190, 232, 255], fog));
          g.addColorStop(0.16, fill([70, 140, 196], fog));
          g.addColorStop(1, '#020812');
          ctx.fillStyle = g;
          ctx.fillRect(-60, land1.y, VIEW_W + 120, VIEW_H + 80 - land1.y);
          ctx.strokeStyle = fill([222, 244, 255], fog, 0.55);
          ctx.lineWidth = Math.max(1, 3 * land1.k);
          ctx.beginPath();
          for (let c = -9; c < 10; c++) {
            const px = land1.x + (c * 110 + hash(c, i) * 50) * land1.k;
            ctx.moveTo(px, land1.y);
            ctx.lineTo(px + 14 * land1.k, land1.y + 60 * land1.k);
            ctx.lineTo(px - 8 * land1.k, land1.y + 140 * land1.k);
          }
          ctx.stroke();
        }
      } else {
        if (land0.y > land1.y - 1) {
          ctx.fillStyle = fill(this.ground[band], fog);
          ctx.fillRect(-60, land1.y, VIEW_W + 120, land0.y - land1.y + 1.5);
          if (theme.id === 'frozen_lake' && band) quad(land0, land1, -900, 900, fill([150, 214, 245], fog, 0.45));
          if (theme.id === 'volcanic_vents' && i % 9 < 2) {
            const pulse = 0.65 + Math.sin(t * 3 + i) * 0.25;
            for (const side of [-1, 1]) quad(land0, land1, side * (430 + hash(i >> 3) * 160) - 60, side * (430 + hash(i >> 3) * 160) + 60, fill([255, 120, 30], fog * 0.6, pulse));
          }
        }
        // Ramp sides hang from the road edge down to the ground
        if (land0.y - a.y > 1) {
          for (const e of [-this.half - 14, this.half + 14]) {
            ctx.fillStyle = fill([44, 62, 92], fog);
            ctx.beginPath();
            ctx.moveTo(a.x + e * a.k, a.y);
            ctx.lineTo(b.x + e * b.k, b.y);
            ctx.lineTo(land1.x + e * land1.k, land1.y);
            ctx.lineTo(land0.x + e * land0.k, land0.y);
            ctx.fill();
          }
        }
        if (a.y > b.y - 0.5) {
          const kerb = (i >> 1) & 1;
          // Slices a pixel or two tall have no room for detail
          const tall = a.y - b.y;
          if (tall > 1) quad(a, b, -this.half - 40, this.half + 40, fill(blend(this.ground[0], [255, 255, 255], 0.35), fog));
          quad(a, b, -this.half - 13, this.half + 13, fill(kerb ? this.accent : [246, 250, 255], fog));
          const x = this.lapX(s0 + SEG / 2);
          const ice = track.zones.some((zn) => zn.kind === 'ice' && x >= zn.x && x < zn.x + zn.w);
          const ramp = track.ramps.some((r) => x >= r.x && x < r.x + r.w);
          quad(a, b, -this.half, this.half, fill(ramp ? (kerb ? [30, 58, 110] : [40, 74, 134]) : ice ? (band ? [140, 212, 244] : [168, 228, 252]) : this.road[band], fog));
          if (this.mirror && !ramp && tall > 1.6) {
            ctx.globalAlpha = clamp((ice ? 0.62 : shine(theme) * 0.8) * (1 - fog) * (0.88 + Math.sin(i * 1.9 + t * 2) * 0.12), 0, 1);
            quad(a, b, -this.half, this.half, this.mirror);
            ctx.globalAlpha = 1;
          }
          if (ramp) {
            // Chevrons point up the kicker
            for (const lane of this.mids) if (kerb) quad(a, b, lane * this.shape.laneW - 26, lane * this.shape.laneW + 26, fill([253, 224, 71], fog, 0.92));
          } else {
            const line: Tone = theme.id === 'neon_arcade' ? this.accent : [255, 255, 255];
            if (i % 4 < 2 && tall > 0.8) strips(a, b, seams, 6, fill(line, fog, 0.62));
            // Tyre ruts hold loose snow
            if (!ice) {
              if (tall > 2.5) strips(a, b, this.mids.flatMap((lane) => [-29, 19].map((w) => lane * this.shape.laneW + w + Math.sin(i * 0.31 + lane * 4) * 5)), 10, fill([16, 26, 46], fog, 0.13));
            } else if (i % 3 === 0) quad(a, b, -this.half + hash(i) * this.half * 1.6, -this.half + hash(i) * this.half * 1.6 + 26, fill([255, 255, 255], fog, 0.6));
          }
          const crack = track.zones.find((zn) => zn.kind === 'crack' && lap < 1 && x >= zn.x && x < zn.x + zn.w);
          if (crack) for (let c = 0; c < 5; c++) {
            const cx = -this.half + 40 + c * (this.half * 0.4) + Math.sin(i * 2.1 + c * 5) * 22;
            quad(a, b, cx - 5, cx + 5, fill([6, 16, 34], fog, 0.85));
          }
          if (this.hot && s0 > this.s + 10 && s0 < this.hot.to) {
            // Danger lanes: the stripes run towards the player, faster as the blow gets close
            const { lanes, heat } = this.hot;
            const stripe = Math.sin(i * 0.9 + t * (10 + heat * 16)) * 0.12;
            for (const lane of lanes) {
              const m = (lane - (this.shape.lanes - 1) / 2) * this.shape.laneW;
              const w = this.shape.laneW * 0.46;
              quad(a, b, m - w, m + w, `rgba(255,38,72,${0.42 + heat * 0.28 + stripe})`);
              for (const e of [-1, 1]) quad(a, b, m + e * w - 5, m + e * w + 5, 'rgba(255,214,222,0.95)');
            }
          }
          if (x1 < x0 || Math.floor(this.lapX(s0) / SEG) === 10) this.drawGrid(ctx, a, b);
        }
      }
      // From above, the roof is cut away
      if (this.cave && this.cam !== 'sky') this.drawRoof(ctx, i, s0, s1, fog);
      this.drawRoadside(ctx, set, i, s0, near, Boolean(hole), t);
      while (q < queue.length && queue[q].s >= s0) {
        const it = queue[q++];
        const p = this.onLane(it.s, it.lane, it.up);
        if (!p || p.x < -400 || p.x > VIEW_W + 400) continue;
        ctx.globalAlpha = clamp((FAR - (it.s - this.s)) / 500, 0, 1) * clamp((it.s - this.s + this.back - (this.cam === 'inside' ? 62 : 90)) / (this.cam === 'inside' ? 16 : 70), 0, 1);
        it.draw(ctx, p);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Chequered start and finish line. */
  private drawGrid(ctx: Ctx, a: Spot, b: Spot): void {
    for (let r = 0; r < 2; r++) {
      const y0 = a.y + (b.y - a.y) * (r / 2);
      const y1 = a.y + (b.y - a.y) * ((r + 1) / 2);
      for (let c = 0; c < 16; c++) {
        ctx.fillStyle = (c + r) % 2 ? '#0f172a' : '#ffffff';
        const x = a.x + (-this.half + c * (this.half / 8)) * a.k;
        ctx.fillRect(x, y1, (this.half / 8) * a.k + 1, y0 - y1 + 1);
      }
    }
  }

  private drawRoof(ctx: Ctx, i: number, s0: number, s1: number, fog: number): void {
    const height = (s: number) => hillAt(this.track, this.lapX(s)).h + 430 + Math.sin(s * 0.004) * 50;
    const a = this.at(s0, 0, height(s0));
    const b = this.at(s1, 0, height(s1));
    if (!a || !b) return;
    const rock: Tone = Math.floor(i / 5) % 2 ? [22, 58, 96] : [16, 46, 80];
    if (b.y > a.y) {
      ctx.fillStyle = css(blend(rock, this.haze, fog));
      ctx.fillRect(-60, a.y - 1, VIEW_W + 120, b.y - a.y + 2);
    }
    if (i % 3) return;
    for (let c = 0; c < 4; c++) {
      const x = a.x + (hash(i, c) - 0.5) * 2100 * a.k;
      const l = (70 + hash(i, c + 9) * 130) * a.k;
      const w = 20 * a.k;
      ctx.fillStyle = css(blend([150, 220, 250], this.haze, fog));
      ctx.beginPath();
      ctx.moveTo(x - w, a.y - 2);
      ctx.lineTo(x + w, a.y - 2);
      ctx.lineTo(x, a.y + l);
      ctx.fill();
    }
  }

  private drawRoadside(ctx: Ctx, set: { big: SceneryKind[]; small: SceneryKind[] }, i: number, s0: number, near: number, hole: boolean, t: number): void {
    const { theme, track } = this;
    const x = this.lapX(s0);
    const slot = Math.floor(x / SCENERY_STEP);
    const starts = Math.floor(this.lapX(s0 - SEG) / SCENERY_STEP) !== slot;
    const h = hillAt(track, x).h;
    ctx.globalAlpha = clamp((1 - near) * 5, 0, 1);
    if (starts && !hole) {
      const depth = near * 0.95;
      const put = (kind: SceneryKind, dx: number, size: number, flip: boolean) => {
        const p = this.at(s0, dx, h);
        if (p && p.x > -300 * p.k - 200 && p.x < VIEW_W + 300 * p.k + 200) drawScenery(ctx, theme, kind, p.x, p.y + 4 * p.k, p.k * size, depth, flip);
      };
      // Everyone turns out for the start, the finish and a few good corners in between
      const patch = Math.floor(x / 1690);
      const busy = x < 1500 || x > track.length - 1050 ? 2 : x % 1690 < 650 && hash(patch, 17) > 0.35 ? 1 : 0;
      const watched = (side: number) => slot % 2 === 0 && (busy === 2 || (busy === 1 && side === (hash(patch, 18) > 0.5 ? 1 : -1)));
      for (const side of [-1, 1]) {
        const n = slot * 2 + (side > 0 ? 1 : 0);
        put(set.big[Math.floor(hash(n, 3) * set.big.length)], side * (720 + hash(n, 1) * 520), 1.7 + hash(n, 2) * 1.1, side > 0);
        if (watched(side)) {
          const p = this.at(s0, side * 430, h);
          if (p && p.x > -240 * p.k && p.x < VIEW_W + 240 * p.k) drawCrowd(ctx, theme, p.x, p.y + 4 * p.k, p.k * 1.1, t, n, near);
        }
        else if (theme.id === 'neon_arcade' && n % 11 === 3) put('billboard', side * 430, 1, false);
        else if (hash(n, 5) > 0.3) put(set.small[Math.floor(hash(n, 6) * set.small.length)], side * (300 + hash(n, 7) * 130), 0.78 + hash(n, 8) * 0.35, side > 0);
      }
    }
    // Marker posts keep the road edge readable at speed
    if (i % 5 === 0 && !hole) {
      const y = roadAt(track, x).h;
      for (const e of [-this.half - 30, this.half + 30]) {
        const p = this.at(s0, e, y);
        if (!p) continue;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(p.x - 3.5 * p.k, p.y - 46 * p.k, 7 * p.k, 46 * p.k);
        ctx.fillStyle = theme.accentHex;
        ctx.fillRect(p.x - 3.5 * p.k, p.y - 44 * p.k, 7 * p.k, 14 * p.k);
      }
    }
    // Arrow boards warn of a hard bend
    if (i % 9 === 0 && !hole) {
      const turn = bendAt(track, this.lapX(s0 + 260)).k;
      if (Math.abs(turn) > 0.00032) this.drawArrow(ctx, s0, h, Math.sign(turn));
    }
    const gate = Math.floor(x / SEG);
    if (gate === 10) this.drawGate(ctx, s0, h, t, true);
    else if (!hole && gate % 47 === 30) this.drawGate(ctx, s0, h, t, false);
    ctx.globalAlpha = 1;
  }

  private drawArrow(ctx: Ctx, s: number, h: number, dir: number): void {
    const p = this.at(s, -dir * (this.half + 92), h);
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.k * dir, p.k);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-4, -40, 8, 40);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-50, -96, 100, 58);
    ctx.fillStyle = '#fde047';
    for (const x of [-34, 4]) {
      ctx.beginPath();
      ctx.moveTo(x, -90);
      ctx.lineTo(x + 14, -90);
      ctx.lineTo(x + 34, -67);
      ctx.lineTo(x + 14, -44);
      ctx.lineTo(x, -44);
      ctx.lineTo(x + 18, -67);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Archways over the road; every world builds its own. */
  private drawGate(ctx: Ctx, s: number, h: number, t: number, start: boolean): void {
    const p = this.at(s, 0, h);
    if (!p) return;
    const { theme } = this;
    const w = this.half + 60;
    ctx.save();
    if (this.cam === 'sky') ctx.globalAlpha *= 0.55;
    ctx.translate(p.x, p.y);
    ctx.scale(p.k, p.k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (start) {
      for (const x of [-w, w]) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x - 13, -330, 26, 330);
        ctx.fillStyle = theme.accentHex;
        for (let y = 0; y < 5; y++) ctx.fillRect(x - 13, -320 + y * 66, 26, 22);
      }
      ctx.fillStyle = '#0b1324';
      ctx.fillRect(-w - 13, -372, w * 2 + 26, 78);
      for (let c = 0; c < 26; c++) for (let r = 0; r < 2; r++) {
        ctx.fillStyle = (c + r) % 2 ? '#ffffff' : '#0f172a';
        ctx.fillRect(-w - 13 + c * ((w * 2 + 26) / 26), -294 + r * 13, (w * 2 + 26) / 26, 13);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 58px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FROSTI', 0, -314);
    } else if (theme.id === 'neon_arcade' || theme.id === 'orbital_space') {
      for (const [r, a, lw] of [[330, 0.3, 26], [330, 0.95, 9], [306, 0.7, 4]] as const) {
        ctx.strokeStyle = css(r === 306 ? [34, 211, 238] : this.accent, a * (0.8 + Math.sin(t * 5 + s) * 0.2));
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.ellipse(0, -90, r, r * 0.94, 0, Math.PI * 0.94, Math.PI * 2.06);
        ctx.stroke();
      }
    } else if (theme.id === 'dawn_village' || theme.id === 'blizzard_night') {
      for (const x of [-w, w]) {
        ctx.fillStyle = '#5b3a20';
        ctx.fillRect(x - 9, -290, 18, 290);
      }
      ctx.strokeStyle = '#3a2415';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-w, -282);
      ctx.quadraticCurveTo(0, -196, w, -282);
      ctx.stroke();
      const flags = ['#f43f5e', '#fde047', '#38bdf8', '#4ade80'];
      for (let i = 1; i < 14; i++) {
        const u = i / 14;
        const x = -w + u * w * 2;
        const y = -282 + 4 * u * (1 - u) * 43;
        ctx.fillStyle = flags[i % 4];
        ctx.beginPath();
        ctx.moveTo(x - 15, y);
        ctx.lineTo(x + 15, y);
        ctx.lineTo(x + Math.sin(t * 5 + i) * 6, y + 34);
        ctx.fill();
      }
    } else {
      // Rock, ice, stone or bone arch
      const [lit, dark]: [Tone, Tone] =
        theme.id === 'volcanic_vents' ? [[74, 48, 40], [34, 20, 18]]
        : theme.id === 'monarch_citadel' ? [[92, 44, 60], [44, 18, 28]]
        : theme.id === 'storm_canyon' ? [[104, 120, 146], [54, 66, 88]]
        : [[176, 226, 250], [62, 128, 178]];
      const arch = (o: number, i: number, tone: Tone) => {
        ctx.fillStyle = css(blend(tone, this.haze, 0.12));
        ctx.beginPath();
        ctx.moveTo(-o, 6);
        ctx.quadraticCurveTo(-o - 20, -300, -o * 0.4, -o * 0.98);
        ctx.quadraticCurveTo(0, -o * 1.2, o * 0.46, -o * 0.94);
        ctx.quadraticCurveTo(o + 26, -290, o, 6);
        ctx.lineTo(i, 6);
        ctx.quadraticCurveTo(i - 6, -i * 0.95, 0, -i * 0.94);
        ctx.quadraticCurveTo(-i + 6, -i * 0.95, -i, 6);
        ctx.fill();
      };
      arch(w + 110, w - 26, dark);
      arch(w + 96, w + 26, lit);
      ctx.fillStyle = css(blend(rgb(theme.groundHex), [255, 255, 255], 0.3));
      ctx.beginPath();
      ctx.ellipse(0, -(w + 110) * 1.02, w * 0.6, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = css(this.accent, 0.6 + Math.sin(t * 2 + s) * 0.25);
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (const x of [-1, 1]) {
        ctx.moveTo(x * (w + 60), -20);
        ctx.lineTo(x * (w + 44), -90);
        ctx.lineTo(x * (w + 66), -150);
        ctx.lineTo(x * (w + 40), -220);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Snow, embers, rain or stardust streaming past the camera. */
  private drawRush(ctx: Ctx, t: number): void {
    const { theme } = this;
    const id = theme.id;
    const rain = id === 'storm_canyon';
    const count = id === 'blizzard_night' ? 130 : rain ? 110 : 70;
    const depth = 1500;
    ctx.strokeStyle = css(rgb(theme.particleHex), rain ? 0.4 : 0.8);
    ctx.fillStyle = css(rgb(theme.particleHex), 0.85);
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const d = 70 + ((((hash(i, 2) * depth - this.s * 0.9 - t * 40) % depth) + depth) % depth);
      const fall = id === 'volcanic_vents' ? -60 : id === 'orbital_space' ? 0 : rain ? 700 : 80;
      const y = ((((hash(i, 1) * 520 - t * fall) % 520) + 520) % 520) - 10;
      const x = (hash(i) - 0.5) * 1700 + Math.sin(t * 0.7 + i) * 24;
      const k = this.zoom / d;
      const k2 = this.zoom / (d + 26);
      const px = VIEW_W / 2 + x * k;
      const py = this.horizon + (this.eye - y) * k;
      if (px < -20 || px > VIEW_W + 20 || py < -20 || py > VIEW_H + 20) continue;
      ctx.lineWidth = Math.min(4.5, (rain ? 1.1 : 2.4) * k);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(VIEW_W / 2 + x * k2, this.horizon + (this.eye - y - (rain ? 34 : 0)) * k2);
      ctx.stroke();
    }
  }
}
