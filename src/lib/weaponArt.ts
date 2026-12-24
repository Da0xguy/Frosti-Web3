import type { BladeLook, GunLook } from '../data/weapons';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b1220';

function path(ctx: Ctx, pts: number[], fill: string | CanvasGradient): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i) ctx.lineTo(pts[i], pts[i + 1]);
    else ctx.moveTo(pts[i], pts[i + 1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

/** Every blade is held at the origin and points up. */
export function drawBlade(ctx: Ctx, edge: string, look: BladeLook = 'sword'): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  const steel = ctx.createLinearGradient(-4, 0, 4, 0);
  steel.addColorStop(0, '#94a3b8');
  steel.addColorStop(0.48, '#f8fafc');
  steel.addColorStop(0.52, '#cbd5e1');
  steel.addColorStop(1, edge);

  if (look === 'anchor') {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-3.2, -52, 6.4, 66, 3);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, -40, 21, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    path(ctx, [-29, -32, -20, -51, -13, -36], edge);
    path(ctx, [29, -32, 20, -51, 13, -36], edge);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 18, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    return;
  }
  if (look === 'trident') {
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.roundRect(-2.4, -56, 4.8, 82, 2.4);
    ctx.fill();
    ctx.stroke();
    path(ctx, [-2.8, -54, 0, -86, 2.8, -54], steel);
    path(ctx, [-15, -76, -9.5, -58, 0, -54, 0, -49, -13, -55], edge);
    path(ctx, [15, -76, 9.5, -58, 0, -54, 0, -49, 13, -55], edge);
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, -51, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }
  if (look === 'daggers') {
    ctx.fillStyle = '#3b0a1e';
    ctx.fillRect(-2, -2, 4, 11);
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.roundRect(-6.5, -5, 13, 3.6, 1.8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3.6, -5);
    ctx.quadraticCurveTo(-6, -24, 5, -38);
    ctx.quadraticCurveTo(5, -20, 3.6, -5);
    ctx.closePath();
    ctx.fillStyle = steel;
    ctx.fill();
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#3f2a1d';
  ctx.fillRect(-2.2, -2, 4.4, 13);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 12, 2.8, 0, Math.PI * 2);
  ctx.roundRect(-8.5, -5.5, 17, 4, 2);
  ctx.fill();
  path(ctx, [-3.8, -5.5, -3.2, -48, 1.6, -59, 3.8, -47, 3.8, -5.5], steel);
  ctx.strokeStyle = 'rgba(15,23,42,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-0.3, -9);
  ctx.lineTo(0, -46);
  ctx.stroke();
}

/** Every gun is held at the origin and points right. */
export function drawGun(ctx: Ctx, look: GunLook, accent: string): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  };
  const ball = (x: number, y: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  box(-4, 0, 7, 12, 2, '#0f172a');
  if (look === 'cannon') {
    box(-16, -14, 40, 18, 7, '#1e3a8a');
    box(22, -17, 13, 24, 4, '#94a3b8');
    ctx.fillStyle = accent;
    ctx.fillRect(-8, -9, 6, 8);
    ctx.fillRect(2, -9, 6, 8);
    ctx.fillRect(12, -9, 6, 8);
  } else if (look === 'bubble') {
    box(-8, -8, 22, 10, 5, '#f97316');
    ball(0, -13, 8.5, 'rgba(186,230,253,0.92)');
    ctx.beginPath();
    ctx.ellipse(21, -3, 5, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.stroke();
    box(13, -5, 6, 5, 1, '#c2410c');
  } else if (look === 'rail') {
    box(-18, -9, 28, 11, 3, '#475569');
    box(8, -10, 38, 4, 1.5, '#e2e8f0');
    box(8, -3, 38, 4, 1.5, '#e2e8f0');
    ctx.fillStyle = accent;
    ctx.fillRect(12, -5.6, 32, 2.2);
    box(-6, -14, 13, 4, 2, '#0f172a');
  } else {
    box(-9, -8, 28, 11, 5, '#2563eb');
    ball(-1, -13, 7.5, accent);
    box(18, -6.5, 11, 7.5, 2, '#e0f2fe');
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(4, -4.5, 11, 2.6);
  }
}

/** Jagged lightning through each list of points, fading out. */
export function drawBolts(ctx: Ctx, bolts: { pts: [number, number][]; left: number }[], color: string): void {
  for (const b of bolts) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.left * 4);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    b.pts.forEach(([x, y], i) => {
      if (!i) {
        ctx.moveTo(x, y);
        return;
      }
      const [px, py] = b.pts[i - 1];
      for (let k = 1; k <= 5; k++) {
        const jag = k === 5 ? 0 : (Math.random() - 0.5) * 26;
        ctx.lineTo(px + ((x - px) * k) / 5 + jag, py + ((y - py) * k) / 5 + jag);
      }
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
