import type { LevelThemeSpec } from '../types';
import { weather } from './naturalArt';

/** Scenery pieces for every world, painted once and then stamped at any size. */

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

export const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: Rgb, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: string, b: string, t: number): string => css(blend(rgb(a), rgb(b), t));

/** Stable pseudo-random value for item `i`. */
export function hash(i: number, salt = 0): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export type SceneryKind =
  | 'pine' | 'pines' | 'cabin' | 'lamp' | 'rock' | 'crystal' | 'snowman' | 'igloo' | 'windmill' | 'billboard'
  | 'neonTower' | 'palm' | 'lavaRock' | 'deadTree' | 'obelisk' | 'yetiStatue' | 'pylon' | 'berg' | 'ship' | 'dish' | 'dome'
  | 'rocket' | 'tower' | 'gargoyle' | 'brazier' | 'mushroom' | 'column' | 'boulder' | 'signs' | 'logs' | 'tent';

/** Painted box: feet on y = 0, up to 330 tall and 170 to each side. */
const BOX_W = 340;
const BOX_H = 340;
const FOOT = 10;

function poly(c: Ctx, pts: number[], fill: string, stroke?: string, width = 2): void {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
}

function ball(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, a = 0.55): void {
  const g = c.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, css(rgb(color), a));
  g.addColorStop(1, css(rgb(color), 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function windows(c: Ctx, x: number, y: number, cols: number, rows: number, dx: number, dy: number, color: string, salt: number): void {
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) box(c, x + k * dx, y + r * dy, dx * 0.55, dy * 0.52, hash(r * 9 + k, salt) > 0.4 ? color : 'rgba(6,12,26,0.6)');
  }
}

/** A spruce built from hundreds of drooping boughs, each with its own snow. */
function pineTree(c: Ctx, x: number, h: number, th: LevelThemeSpec, tone = '#1d5a45'): void {
  const snow = mix(th.groundHex, '#ffffff', 0.45);
  const snowShade = mix(th.groundHex, th.fogHex, 0.42);
  const dark = mix(tone, '#03110f', 0.68);
  const lit = mix(tone, th.sunHex, 0.2);
  c.save();
  c.translate(x, 0);
  c.lineCap = 'round';
  poly(c, [-h * 0.026, 2, -h * 0.012, -h * 0.5, h * 0.012, -h * 0.5, h * 0.03, 2], '#2c1e14');
  const tiers = 17;
  const salt = Math.round(h + x);
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1);
    const y = -h * (0.09 + f * 0.86);
    const reach = h * (0.29 * (1 - f) ** 0.82 + 0.014) * (0.86 + hash(k, salt) * 0.24);
    const n = Math.max(5, Math.round(17 * (1 - f * 0.65)));
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        const u = (i + hash(i + k * 20, salt + pass) * 0.8) / n * 2 - 1;
        const tx = u * reach * (pass ? 0.9 : 1);
        const ty = y + Math.abs(u) ** 1.4 * h * 0.052 + (hash(i, k + salt) - 0.5) * h * 0.016;
        if (pass === 2 && hash(i * 3 + k, salt + 9) < 0.24) continue;
        c.strokeStyle = pass === 0 ? dark : pass === 1 ? (u > -0.1 ? lit : css(rgb(tone))) : u > -0.25 ? snow : snowShade;
        c.lineWidth = h * (pass === 0 ? 0.03 : pass === 1 ? 0.013 : 0.014) * (1 - f * 0.55);
        c.beginPath();
        c.moveTo(tx * 0.42, y - h * 0.034 - (pass === 2 ? h * 0.008 : 0));
        c.quadraticCurveTo(tx * 0.8, y - h * 0.02 - (pass === 2 ? h * 0.012 : 0), tx * (pass === 2 ? 0.94 : 1), ty - (pass === 2 ? h * 0.012 : 0));
        c.stroke();
      }
    }
  }
  c.lineWidth = h * 0.009;
  c.strokeStyle = dark;
  c.beginPath();
  c.moveTo(0, -h * 0.93);
  c.lineTo(0, -h);
  c.stroke();
  ball(c, 0, 0, h * 0.17, h * 0.022, snow);
  c.restore();
}

const PAINT: Record<SceneryKind, (c: Ctx, th: LevelThemeSpec) => void> = {
  pine: (c, th) => pineTree(c, 0, 290, th),
  pines: (c, th) => {
    pineTree(c, -76, 200, th, '#1a4a44');
    pineTree(c, 78, 226, th, '#1a4a44');
    pineTree(c, 4, 280, th);
  },
  cabin: (c, th) => {
    glow(c, 0, -60, 165, '#ffb75e', 0.34);
    box(c, -100, -104, 200, 104, '#6b4427');
    for (let i = 0; i < 6; i++) {
      box(c, -100, -104 + i * 18, 200, 3, '#3a2313');
      ball(c, -100, -94 + i * 18, 6, 7, '#8a5c38');
      ball(c, 100, -94 + i * 18, 6, 7, '#8a5c38');
    }
    box(c, 40, -214, 28, 74, '#5a6373');
    box(c, 35, -220, 38, 10, th.groundHex);
    poly(c, [-130, -96, 0, -196, 130, -96], '#40281a');
    c.fillStyle = mix(th.groundHex, '#ffffff', 0.4);
    c.beginPath();
    c.moveTo(-138, -94);
    c.lineTo(0, -210);
    c.lineTo(138, -94);
    c.quadraticCurveTo(112, -84, 98, -102);
    c.quadraticCurveTo(50, -126, 0, -166);
    c.quadraticCurveTo(-52, -126, -98, -102);
    c.quadraticCurveTo(-114, -84, -138, -94);
    c.fill();
    box(c, -18, -66, 38, 66, '#2a170b');
    box(c, 10, -36, 4, 6, '#fbbf24');
    for (const x of [-78, 40]) {
      box(c, x - 4, -76, 46, 42, '#2a170b');
      box(c, x, -72, 38, 34, '#ffd98a');
      box(c, x + 17, -72, 3, 34, '#7a4a22');
      box(c, x, -56, 38, 3, '#7a4a22');
      box(c, x - 6, -36, 50, 6, th.groundHex);
    }
    ball(c, 0, -134, 13, 13, '#ffd98a');
  },
  lamp: (c, th) => {
    glow(c, 26, -214, 90, th.accentHex, 0.6);
    box(c, -5, -220, 9, 220, '#26334a');
    box(c, -12, -12, 23, 12, '#1a2436');
    c.strokeStyle = '#26334a';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(0, -216);
    c.quadraticCurveTo(4, -242, 34, -236);
    c.stroke();
    poly(c, [16, -232, 44, -232, 38, -208, 22, -208], '#fff6d6', '#26334a', 3);
    ball(c, 30, -238, 18, 5, th.groundHex);
  },
  rock: (c, th) => {
    poly(c, [-92, 0, -78, -46, -40, -92, 8, -84, 52, -110, 88, -52, 98, 0], mix('#5a6b85', th.fogHex, 0.3));
    poly(c, [-40, -92, 8, -84, -8, -30, -58, 0, -92, 0, -78, -46], mix('#33425c', th.fogHex, 0.3));
    poly(c, [-78, -46, -40, -92, 8, -84, 52, -110, 74, -72, 44, -78, 16, -62, -22, -72, -52, -46], mix(th.groundHex, '#ffffff', 0.4));
  },
  boulder: (c, th) => {
    poly(c, [-44, 0, -50, -26, -22, -52, 18, -54, 46, -26, 42, 0], mix('#52637e', th.fogHex, 0.3));
    poly(c, [-50, -26, -22, -52, 18, -54, 34, -38, 4, -34, -20, -24], mix(th.groundHex, '#ffffff', 0.4));
  },
  crystal: (c, th) => {
    glow(c, 0, -80, 150, th.accentHex, 0.5);
    for (const [x, h, w, lean] of [[-62, 104, 20, -20], [58, 126, 22, 18], [-24, 172, 26, -8], [22, 226, 30, 8]] as const) {
      poly(c, [x - w, 0, x - w * 0.8 + lean, -h * 0.76, x + lean * 1.5, -h, x + lean, -h * 0.68, x, 0], mix(th.accentHex, '#ffffff', 0.55));
      poly(c, [x, 0, x + lean, -h * 0.68, x + lean * 1.5, -h, x + w * 0.9 + lean, -h * 0.72, x + w, 0], mix(th.accentHex, '#0a1e4a', 0.35));
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + lean, -h * 0.68);
      c.lineTo(x + lean * 1.5, -h);
      c.stroke();
    }
    ball(c, 0, 0, 96, 9, th.groundHex);
  },
  snowman: (c, th) => {
    ball(c, 0, -36, 44, 40, '#dbe9f8');
    ball(c, 5, -40, 38, 34, '#f8fbff');
    ball(c, 0, -94, 30, 28, '#f8fbff');
    box(c, -26, -78, 54, 11, th.accentHex);
    box(c, 14, -72, 12, 34, th.accentHex);
    poly(c, [2, -96, 34, -90, 2, -88], '#fb923c');
    ball(c, -8, -102, 3.4, 4, '#0f172a');
    ball(c, 12, -102, 3.4, 4, '#0f172a');
    box(c, -28, -124, 58, 7, '#1e293b');
    box(c, -18, -156, 38, 34, '#1e293b');
    c.strokeStyle = '#4a2f1b';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(-38, -56);
    c.lineTo(-78, -86);
    c.moveTo(38, -56);
    c.lineTo(80, -94);
    c.stroke();
  },
  igloo: (c, th) => {
    ball(c, 0, 0, 122, 108, mix(th.groundHex, th.fogHex, 0.2));
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 122, 108, 0, Math.PI, 0);
    c.clip();
    c.strokeStyle = mix(th.accentHex, th.fogHex, 0.4);
    c.lineWidth = 3;
    for (let r = 1; r < 5; r++) {
      box(c, -122, -r * 24, 244, 3, mix(th.accentHex, th.fogHex, 0.5));
      for (let k = -5; k < 6; k++) box(c, k * 34 + (r % 2) * 17, -r * 24, 3, 24, mix(th.accentHex, th.fogHex, 0.5));
    }
    c.restore();
    box(c, -160, 0, 320, 120, 'rgba(0,0,0,0)');
    c.clearRect(-170, 0, 340, 120);
    ball(c, 0, -2, 46, 58, '#cfe6f7');
    glow(c, 0, -20, 60, '#ffb75e', 0.9);
    c.fillStyle = '#3a1d0c';
    c.beginPath();
    c.ellipse(0, 0, 30, 42, 0, Math.PI, 0);
    c.fill();
    c.clearRect(-170, 0, 340, 120);
  },
  windmill: (c, th) => {
    poly(c, [-44, 0, -28, -196, 28, -196, 44, 0], '#7c5636', '#2b1a0e', 3);
    for (let i = 1; i < 6; i++) box(c, -42, -i * 34, 84, 3, '#4c311c');
    poly(c, [-42, -192, 0, -240, 42, -192], mix(th.groundHex, '#ffffff', 0.35), '#2b1a0e', 3);
    box(c, -12, -44, 24, 44, '#25150a');
    box(c, -10, -120, 20, 24, '#ffd98a');
    c.save();
    c.translate(0, -190);
    c.rotate(0.42);
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 2);
      box(c, -3, -128, 6, 128, '#2b1a0e');
      box(c, 3, -126, 27, 96, 'rgba(240,247,255,0.86)');
      for (let j = 0; j < 4; j++) box(c, 3, -124 + j * 26, 27, 3, '#7c5636');
    }
    c.restore();
    ball(c, 0, -190, 9, 9, '#2b1a0e');
  },
  billboard: (c, th) => {
    box(c, -92, -110, 9, 110, '#334155');
    box(c, 84, -110, 9, 110, '#334155');
    glow(c, 0, -160, 165, th.accentHex, 0.3);
    box(c, -128, -222, 256, 116, '#0b1324');
    c.strokeStyle = th.accentHex;
    c.lineWidth = 6;
    c.strokeRect(-125, -219, 250, 110);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = 'italic 900 62px Oxanium, sans-serif';
    c.fillText('FROSTI', 0, -148);
    c.fillStyle = th.accentHex;
    c.font = '700 20px Oxanium, sans-serif';
    c.fillText('SNOW DRIFTER CUP', 0, -120);
    ball(c, 0, -224, 132, 8, th.groundHex);
  },
  neonTower: (c, th) => {
    const alt = '#22d3ee';
    box(c, -62, -300, 124, 300, '#150b30');
    box(c, 20, -300, 42, 300, '#0d0722');
    windows(c, -52, -286, 5, 13, 21, 21, th.accentHex, 4);
    for (const [x, col] of [[-62, th.accentHex], [59, alt]] as const) box(c, x, -300, 4, 300, col);
    box(c, -62, -302, 124, 5, alt);
    box(c, -3, -334, 6, 34, '#475569');
    glow(c, 0, -332, 26, '#fb7185', 0.9);
    c.save();
    c.translate(-84, -210);
    glow(c, 0, 0, 80, alt, 0.5);
    box(c, -16, -56, 32, 112, '#080416');
    c.strokeStyle = alt;
    c.lineWidth = 4;
    c.strokeRect(-16, -56, 32, 112);
    for (let i = 0; i < 4; i++) box(c, -8, -44 + i * 25, 16, 13, i % 2 ? '#fde047' : th.accentHex);
    c.restore();
  },
  palm: (c, th) => {
    c.strokeStyle = th.accentHex;
    c.lineWidth = 9;
    c.lineCap = 'round';
    glow(c, 20, -190, 130, th.accentHex, 0.4);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-10, -110, 20, -190);
    c.stroke();
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 7;
    for (const [x, y] of [[-92, -170], [-64, -238], [20, -262], [100, -236], [124, -166]] as const) {
      c.beginPath();
      c.moveTo(20, -190);
      c.quadraticCurveTo((x + 20) / 2, y - 34, x, y);
      c.stroke();
    }
  },
  lavaRock: (c) => {
    glow(c, 0, -20, 160, '#ff6a1a', 0.55);
    poly(c, [-112, 0, -84, -74, -40, -140, -6, -108, 36, -178, 74, -86, 112, 0], '#221512');
    poly(c, [-40, -140, -6, -108, -20, -50, -70, 0, -112, 0, -84, -74], '#38221c');
    c.strokeStyle = '#ff8a2a';
    c.lineWidth = 7;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(36, -170);
    c.lineTo(22, -118);
    c.lineTo(48, -76);
    c.lineTo(26, -34);
    c.lineTo(44, 0);
    c.moveTo(-40, -128);
    c.lineTo(-52, -76);
    c.lineTo(-30, -38);
    c.lineTo(-46, 0);
    c.stroke();
    c.strokeStyle = '#ffe08a';
    c.lineWidth = 2.4;
    c.stroke();
  },
  deadTree: (c, th) => {
    c.strokeStyle = mix('#2a1c18', th.fogHex, 0.2);
    c.lineCap = 'round';
    const limb = (x: number, y: number, a: number, len: number, w: number, d: number): void => {
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(nx, ny);
      c.stroke();
      if (d === 0) return;
      limb(nx, ny, a - 0.55, len * 0.72, w * 0.62, d - 1);
      limb(nx, ny, a + 0.48, len * 0.68, w * 0.6, d - 1);
    };
    limb(0, 0, -Math.PI / 2 - 0.08, 92, 19, 4);
    ball(c, 0, 0, 40, 9, th.groundHex);
  },
  obelisk: (c, th) => {
    glow(c, 0, -150, 160, th.accentHex, 0.45);
    poly(c, [-34, -34, -26, -240, 0, -286, 0, -20], '#23485a');
    poly(c, [0, -20, 0, -286, 26, -240, 34, -34], '#12303f');
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = th.accentHex;
      c.lineWidth = 5;
      c.beginPath();
      if (i % 2) c.arc(-1, -216 + i * 38, 9, 0, Math.PI * 1.5);
      else {
        c.moveTo(-10, -224 + i * 38);
        c.lineTo(9, -224 + i * 38);
        c.lineTo(0, -206 + i * 38);
      }
      c.stroke();
    }
    ball(c, 0, 0, 70, 9, css(rgb(th.accentHex), 0.35));
  },
  yetiStatue: (c, th) => {
    const stone = mix('#7d93ad', th.fogHex, 0.35);
    const dark = mix('#465a75', th.fogHex, 0.35);
    box(c, -98, -30, 196, 30, dark);
    poly(c, [-88, -30, -104, -128, -62, -188, 62, -188, 104, -128, 88, -30], stone);
    poly(c, [-88, -30, -104, -128, -62, -188, -20, -188, -34, -30], dark);
    ball(c, 0, -216, 70, 66, stone);
    ball(c, 4, -204, 50, 42, dark);
    ball(c, -56, -262, 17, 20, stone);
    ball(c, 56, -262, 17, 20, stone);
    for (const x of [-18, 26]) {
      glow(c, x, -214, 34, th.accentHex, 0.9);
      ball(c, x, -214, 9, 7, '#ffffff');
    }
    poly(c, [-18, -184, -10, -166, -2, -184], '#e2e8f0');
    poly(c, [14, -184, 22, -166, 30, -184], '#e2e8f0');
    poly(c, [-72, -244, -44, -282, 0, -292, 46, -280, 72, -242, 34, -258, 0, -252, -38, -262], mix(th.groundHex, '#ffffff', 0.4));
    ball(c, 0, -30, 104, 9, mix(th.groundHex, '#ffffff', 0.4));
  },
  pylon: (c) => {
    c.strokeStyle = '#4a5a72';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-52, 0);
    c.lineTo(-8, -310);
    c.lineTo(8, -310);
    c.lineTo(52, 0);
    c.stroke();
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const y = -i * 50;
      const w = 52 - i * 7.2;
      c.moveTo(-w, y);
      c.lineTo(w - 7, y - 50);
      c.moveTo(w, y);
      c.lineTo(-w + 7, y - 50);
    }
    c.moveTo(-92, -252);
    c.lineTo(92, -252);
    c.moveTo(-70, -292);
    c.lineTo(70, -292);
    c.stroke();
    for (const x of [-88, 88, -66, 66]) box(c, x - 4, Math.abs(x) > 80 ? -252 : -292, 8, 20, '#94a3b8');
    glow(c, 0, -314, 34, '#fb7185', 0.95);
  },
  berg: (c, th) => {
    poly(c, [-138, 0, -104, -96, -62, -128, -22, -226, 28, -168, 72, -196, 118, -72, 142, 0], '#a9dcf7');
    poly(c, [-138, 0, -104, -96, -62, -128, -22, -226, -34, -96, -60, 0], '#e9f8ff');
    poly(c, [28, -168, 72, -196, 118, -72, 142, 0, 62, 0, 46, -90], mix('#3f8fc4', th.fogHex, 0.25));
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-22, -226);
    c.lineTo(-4, -120);
    c.lineTo(-20, 0);
    c.moveTo(72, -196);
    c.lineTo(58, -100);
    c.stroke();
  },
  ship: (c, th) => {
    c.save();
    c.rotate(-0.13);
    poly(c, [-150, -72, -118, 14, 104, 14, 150, -86, 90, -66, -86, -62], '#5a3b25', '#24150b', 4);
    for (let i = 0; i < 3; i++) box(c, -128 + i * 8, -44 + i * 18, 236 - i * 20, 4, '#3a2415');
    for (let i = 0; i < 5; i++) ball(c, -76 + i * 36, -34, 7, 7, '#1a0f08');
    c.strokeStyle = '#3a2415';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(-32, -62);
    c.lineTo(-32, -270);
    c.moveTo(52, -62);
    c.lineTo(52, -218);
    c.moveTo(-94, -222);
    c.lineTo(30, -222);
    c.stroke();
    poly(c, [-88, -218, 24, -218, 12, -150, -6, -168, -20, -116, -46, -140, -78, -124], 'rgba(226,240,252,0.86)');
    c.restore();
    poly(c, [-170, 6, -130, -26, -60, -10, 20, -30, 96, -8, 170, 6], th.groundHex);
  },
  dish: (c, th) => {
    poly(c, [-30, 0, -10, -112, 10, -112, 30, 0], '#64709a');
    c.save();
    c.translate(0, -160);
    c.rotate(-0.5);
    ball(c, 0, 0, 104, 58, '#8d99c4');
    ball(c, 4, -9, 92, 46, '#d6dcf4');
    c.strokeStyle = '#5b678f';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-60, -20);
    c.lineTo(0, -98);
    c.lineTo(62, -20);
    c.stroke();
    glow(c, 0, -98, 30, th.accentHex, 1);
    c.restore();
  },
  dome: (c, th) => {
    glow(c, 0, -50, 165, th.accentHex, 0.4);
    c.fillStyle = css(rgb(th.accentHex), 0.32);
    c.beginPath();
    c.ellipse(0, -22, 134, 124, 0, Math.PI, 0);
    c.fill();
    pineTree(c, -44, 92, th, '#2b8a63');
    pineTree(c, 40, 106, th, '#2b8a63');
    c.strokeStyle = 'rgba(226,232,255,0.8)';
    c.lineWidth = 4;
    for (const w of [134, 74, 0.1]) {
      c.beginPath();
      c.ellipse(0, -22, w, 124, 0, Math.PI, 0);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-120, -76);
    c.lineTo(120, -76);
    c.stroke();
    box(c, -142, -24, 284, 24, '#4a5380');
    for (let i = 0; i < 9; i++) box(c, -130 + i * 30, -16, 16, 7, i % 2 ? th.accentHex : '#fde68a');
  },
  rocket: (c, th) => {
    box(c, 58, -290, 12, 290, '#4a5380');
    for (let i = 0; i < 7; i++) box(c, 28, -36 - i * 38, 42, 5, '#4a5380');
    poly(c, [-28, -30, -28, -210, 0, -278, 28, -210, 28, -30], '#eef2ff', '#1e2547', 3);
    poly(c, [4, -30, 4, -270, 28, -210, 28, -30], '#b3bce6');
    poly(c, [-28, -92, -62, -14, -28, -30], th.accentHex, '#1e2547', 3);
    poly(c, [28, -92, 62, -14, 28, -30], th.accentHex, '#1e2547', 3);
    ball(c, 0, -180, 13, 13, '#1e2547');
    ball(c, 0, -180, 8, 8, '#7dd3fc');
    poly(c, [-16, -30, 16, -30, 10, -8, -10, -8], '#1e2547');
  },
  tower: (c, th) => {
    box(c, -52, -230, 104, 230, '#33141f');
    box(c, 8, -230, 44, 230, '#210b14');
    for (let i = 0; i < 9; i++) box(c, -52 + (i % 2) * 30, -214 + i * 24, 40, 3, '#1a070f');
    box(c, -66, -250, 132, 24, '#451c2a');
    for (let i = 0; i < 5; i++) box(c, -66 + i * 28, -270, 18, 22, '#451c2a');
    poly(c, [-40, -268, 0, -334, 40, -268], '#5c1b2e');
    for (const y of [-190, -128]) {
      glow(c, 0, y, 44, '#ff7a4a', 0.8);
      box(c, -9, y - 18, 18, 32, '#ffc07a');
    }
    poly(c, [-28, -100, 28, -100, 28, -14, 0, -34, -28, -14], th.accentHex);
    ball(c, 0, -70, 12, 12, '#2b0b16');
    ball(c, 0, 0, 74, 8, th.groundHex);
  },
  gargoyle: (c, th) => {
    box(c, -42, -88, 84, 88, '#3a1a26');
    box(c, -52, -98, 104, 14, '#55293a');
    poly(c, [-34, -98, -22, -160, 22, -160, 34, -98], '#5a4550');
    poly(c, [-24, -150, -124, -216, -98, -148, -72, -152, -42, -118], '#443039');
    poly(c, [24, -150, 124, -216, 98, -148, 72, -152, 42, -118], '#443039');
    ball(c, 0, -178, 26, 24, '#6b545f');
    poly(c, [-24, -190, -34, -226, -8, -200], '#6b545f');
    poly(c, [24, -190, 34, -226, 8, -200], '#6b545f');
    for (const x of [-9, 9]) {
      glow(c, x, -180, 22, th.accentHex, 1);
      ball(c, x, -180, 4, 4, '#ffffff');
    }
  },
  brazier: (c) => {
    glow(c, 0, -130, 130, '#ff8a3a', 0.7);
    poly(c, [-10, 0, -6, -74, 6, -74, 10, 0], '#1f2433');
    poly(c, [-40, -104, 40, -104, 22, -72, -22, -72], '#333b50');
    poly(c, [-28, -104, -34, -134, -14, -130, -2, -190, 16, -138, 30, -146, 27, -104], '#ff7a1a');
    poly(c, [-15, -104, -14, -126, 0, -158, 13, -124, 14, -104], '#ffe08a');
  },
  mushroom: (c, th) => {
    for (const [x, h, r] of [[-54, 74, 36], [50, 98, 42], [0, 164, 62]] as const) {
      glow(c, x, -h, r * 2.1, th.accentHex, 0.5);
      poly(c, [x - r * 0.18, 0, x - r * 0.13, -h, x + r * 0.13, -h, x + r * 0.2, 0], '#cdeffc');
      c.fillStyle = mix(th.accentHex, '#ffffff', 0.18);
      c.beginPath();
      c.ellipse(x, -h, r, r * 0.76, 0, Math.PI, 0);
      c.quadraticCurveTo(x, -h + r * 0.28, x - r, -h);
      c.fill();
      for (const [dx, dy, q] of [[-0.45, 0.24, 0.13], [0.08, 0.5, 0.16], [0.5, 0.22, 0.11]] as const) ball(c, x + r * dx, -h - r * dy, r * q, r * q, '#ffffff');
    }
  },
  column: (c, th) => {
    // Floor-to-roof ice pillar
    poly(c, [-70, 0, -40, -70, -26, -168, -38, -262, -78, -332, 78, -332, 40, -262, 28, -168, 42, -70, 72, 0], mix(th.accentHex, '#0d2c4e', 0.6));
    poly(c, [-70, 0, -40, -70, -26, -168, -38, -262, -78, -332, -20, -332, -8, -168, -18, 0], mix(th.accentHex, '#ffffff', 0.45));
    poly(c, [36, 0, 22, -168, 34, -332, 52, -332, 34, -262, 26, -168, 40, -70, 54, 0], css(rgb('#ffffff'), 0.22));
  },
  signs: (c, th) => {
    box(c, -5, -128, 10, 128, '#5b3a20');
    poly(c, [-62, -120, 40, -120, 60, -102, 40, -84, -62, -84], '#8a5c38', '#2b190c', 3);
    poly(c, [62, -74, -38, -74, -58, -57, -38, -40, 62, -40], '#7a4f2e', '#2b190c', 3);
    ball(c, -6, -122, 56, 6, th.groundHex);
  },
  logs: (c, th) => {
    for (const [x, y] of [[-46, -18], [0, -18], [46, -18], [-23, -50], [23, -50], [0, -82]] as const) {
      ball(c, x, y, 22, 18, '#5b3a20');
      ball(c, x, y, 15, 12, '#c99a66');
      ball(c, x, y, 7, 6, '#9a6b3e');
    }
    ball(c, 0, -98, 24, 7, th.groundHex);
  },
  tent: (c, th) => {
    glow(c, 0, -40, 130, '#ffb75e', 0.4);
    poly(c, [-104, 0, 0, -132, 104, 0], th.accentHex, '#0b1220', 3);
    poly(c, [0, -132, 104, 0, 46, 0], mix(th.accentHex, '#0b1220', 0.4));
    poly(c, [-28, 0, 0, -100, 28, 0], '#ffd98a');
    poly(c, [-28, 0, 0, -100, 4, 0], '#3a1d0c');
    poly(c, [-24, -104, 0, -138, 24, -104, 6, -112, -8, -106], th.groundHex);
  },
};

export interface WorldSet {
  /** Tall pieces that make the skyline beside the road. */
  big: SceneryKind[];
  /** Low pieces close to the road edge. */
  small: SceneryKind[];
}

const WORLDS: Record<string, WorldSet> = {
  dawn_village: { big: ['pines', 'cabin', 'pine', 'windmill', 'pines', 'cabin'], small: ['snowman', 'signs', 'logs', 'lamp', 'boulder'] },
  blizzard_night: { big: ['pines', 'pines', 'cabin', 'pine', 'rock', 'pines'], small: ['lamp', 'boulder', 'tent', 'logs', 'signs'] },
  aurora_ridge: { big: ['obelisk', 'pines', 'yetiStatue', 'pine', 'pines', 'crystal'], small: ['crystal', 'boulder', 'tent', 'signs'] },
  ice_cave_tunnel: { big: ['column', 'crystal', 'mushroom', 'column', 'crystal', 'column'], small: ['mushroom', 'crystal', 'boulder'] },
  frozen_lake: { big: ['berg', 'ship', 'berg', 'igloo', 'berg', 'pines'], small: ['igloo', 'snowman', 'boulder', 'lamp'] },
  volcanic_vents: { big: ['lavaRock', 'deadTree', 'lavaRock', 'column', 'deadTree', 'lavaRock'], small: ['brazier', 'boulder', 'lavaRock'] },
  storm_canyon: { big: ['rock', 'pylon', 'pines', 'rock', 'deadTree', 'rock'], small: ['lamp', 'boulder', 'signs', 'tent'] },
  neon_arcade: { big: ['neonTower', 'neonTower', 'palm', 'neonTower', 'neonTower', 'palm'], small: ['palm', 'lamp', 'crystal'] },
  orbital_space: { big: ['dome', 'rocket', 'dish', 'rock', 'dome', 'dish'], small: ['lamp', 'crystal', 'boulder'] },
  monarch_citadel: { big: ['tower', 'gargoyle', 'tower', 'deadTree', 'tower', 'tower'], small: ['brazier', 'gargoyle', 'boulder'] },
};

export const worldSet = (theme: LevelThemeSpec): WorldSet => WORLDS[theme.id] ?? WORLDS.blizzard_night;

const FOG = [0, 0.24, 0.48, 0.7];
/** Sheet for shapes silhouetted against the lens. */
const SILHOUETTE = 4;
const STONE = new Set<SceneryKind>(['rock', 'boulder', 'lavaRock', 'column', 'berg', 'obelisk', 'yetiStatue', 'tower', 'gargoyle']);
const sheets = new Map<string, HTMLCanvasElement>();

function sheet(theme: LevelThemeSpec, kind: SceneryKind, fog: number): HTMLCanvasElement {
  const key = `${theme.id}:${kind}:${fog}`;
  let el = sheets.get(key);
  if (el) return el;
  el = document.createElement('canvas');
  // Distant copies are small on screen, so they need fewer pixels
  const res = [1.6, 1.1, 0.7, 0.5, 0.8][fog];
  el.width = Math.round(BOX_W * res);
  el.height = Math.round((BOX_H + FOOT) * res);
  const c = el.getContext('2d')!;
  c.scale(res, res);
  c.translate(BOX_W / 2, BOX_H);
  c.lineJoin = 'round';
  PAINT[kind](c, theme);
  weather(el, STONE.has(kind));
  if (fog) {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = fog === SILHOUETTE ? css(blend(rgb(theme.fogHex), [2, 5, 12], 0.72), 0.94) : css(blend(rgb(theme.fogHex), rgb(theme.skyBotHex), 0.45), FOG[fog]);
    c.fillRect(-BOX_W / 2, -BOX_H, BOX_W, BOX_H + FOOT);
  }
  sheets.set(key, el);
  return el;
}

/** Stamps a piece with its feet on (x, y). `depth` 0 is close, 1 is lost in haze, below 0 is a dark silhouette. */
export function drawScenery(ctx: Ctx, theme: LevelThemeSpec, kind: SceneryKind, x: number, y: number, scale: number, depth = 0, flip = false): void {
  const img = sheet(theme, kind, depth < 0 ? SILHOUETTE : Math.min(3, Math.floor(depth * 4)));
  const w = BOX_W * scale;
  const h = (BOX_H + FOOT) * scale;
  // Signs with writing on them never mirror
  if (flip && kind !== 'billboard') {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, y - BOX_H * scale, w, h);
    ctx.restore();
  } else ctx.drawImage(img, x - w / 2, y - BOX_H * scale, w, h);
}
