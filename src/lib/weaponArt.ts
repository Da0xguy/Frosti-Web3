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
  const pole = (top: number, foot: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-2.4, top, 4.8, foot - top, 2.4);
    ctx.fill();
    ctx.stroke();
  };
  const curve = (build: () => void, fill: string | CanvasGradient) => {
    ctx.beginPath();
    build();
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  if (look === 'axe') {
    pole(-50, 16, '#92400e');
    curve(() => { ctx.moveTo(1, -50); ctx.quadraticCurveTo(20, -62, 27, -44); ctx.quadraticCurveTo(26, -28, 14, -22); ctx.quadraticCurveTo(12, -34, 1, -34); }, steel);
    path(ctx, [-1, -49, -19, -40, -1, -37], edge);
    return;
  }
  if (look === 'lance') {
    pole(-60, 24, '#e2e8f0');
    path(ctx, [-5.5, -56, 0, -90, 5.5, -56], steel);
    curve(() => ctx.ellipse(0, -40, 9, 3.4, 0, 0, Math.PI * 2), edge);
    curve(() => ctx.ellipse(0, 20, 7, 2.6, 0, 0, Math.PI * 2), edge);
    return;
  }
  if (look === 'hammer') {
    pole(-44, 20, '#78350f');
    curve(() => ctx.roundRect(-23, -68, 46, 27, 5), '#64748b');
    ctx.fillStyle = edge;
    ctx.fillRect(-23, -60, 7, 11);
    ctx.fillRect(16, -60, 7, 11);
    ctx.fillRect(-3, -67, 6, 25);
    return;
  }
  if (look === 'cleaver') {
    ctx.fillStyle = '#3f2a1d';
    ctx.fillRect(-2.6, -4, 5.2, 17);
    curve(() => { ctx.moveTo(-6, -4); ctx.lineTo(-6, -50); ctx.quadraticCurveTo(10, -60, 22, -48); ctx.quadraticCurveTo(22, -24, 14, -8); ctx.lineTo(6, -4); }, steel);
    curve(() => ctx.arc(-1, -45, 3, 0, Math.PI * 2), '#0b1220');
    return;
  }
  if (look === 'sickles') {
    ctx.fillStyle = '#4c0519';
    ctx.fillRect(-2.2, -8, 4.4, 18);
    curve(() => { ctx.moveTo(-2, -8); ctx.quadraticCurveTo(-14, -38, 20, -44); ctx.quadraticCurveTo(0, -34, 4, -8); }, edge);
    return;
  }
  if (look === 'katana') {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(-2.2, -3, 4.4, 17);
    curve(() => ctx.ellipse(0, -4, 7.5, 2.8, 0, 0, Math.PI * 2), '#fbbf24');
    curve(() => { ctx.moveTo(-2.6, -6); ctx.quadraticCurveTo(-5, -42, 8, -72); ctx.quadraticCurveTo(3, -40, 2.8, -6); }, steel);
    return;
  }
  if (look === 'halberd') {
    pole(-60, 26, '#0f766e');
    path(ctx, [-3, -58, 0, -86, 3, -58], steel);
    curve(() => { ctx.moveTo(2, -62); ctx.quadraticCurveTo(24, -66, 24, -48); ctx.quadraticCurveTo(22, -36, 2, -42); }, steel);
    path(ctx, [-2, -58, -16, -50, -2, -46], edge);
    return;
  }
  if (look === 'rapier') {
    ctx.fillStyle = '#3f2a1d';
    ctx.fillRect(-1.8, -2, 3.6, 13);
    path(ctx, [-1.9, -6, 0, -72, 1.9, -6], steel);
    curve(() => ctx.arc(0, -4, 7.5, Math.PI, 0), edge);
    curve(() => ctx.arc(0, 12, 3.4, 0, Math.PI * 2), '#fffbeb');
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
  } else if (look === 'repeater') {
    box(-14, -9, 24, 12, 4, '#0369a1');
    for (const y of [-9, -4.5, 0]) box(9, y, 23, 3.6, 1.6, '#e0f2fe');
    ball(-3, 5, 6.5, accent);
  } else if (look === 'geyser') {
    box(-18, -13, 30, 16, 8, '#0f766e');
    ball(-4, -5, 6, accent);
    path(ctx, [11, -10, 32, -17, 32, 8, 11, 1], '#ccfbf1');
  } else if (look === 'launcher') {
    box(-18, -15, 46, 9, 4, '#334155');
    box(-18, -5, 46, 9, 4, '#334155');
    ball(29, -10.5, 4.4, accent);
    ball(29, -0.5, 4.4, accent);
    box(-8, -19, 14, 4, 2, '#94a3b8');
  } else if (look === 'horn') {
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(10, -4, 32, -21);
    ctx.lineTo(32, 13);
    ctx.quadraticCurveTo(10, 2, -18, 2);
    ctx.closePath();
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(4, -7, 4, 9);
    ball(32, -4, 4, '#0f172a');
  } else if (look === 'sprayer') {
    box(-12, -8, 24, 10, 4, '#be185d');
    box(-9, -24, 13, 17, 5, accent);
    path(ctx, [12, -6, 27, -12, 27, 5, 12, 0], '#fce7f3');
  } else if (look === 'puffer') {
    box(-16, -9, 20, 12, 5, '#c2410c');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      path(ctx, [17 + Math.cos(a - 0.2) * 12, -4 + Math.sin(a - 0.2) * 12, 17 + Math.cos(a) * 19, -4 + Math.sin(a) * 19, 17 + Math.cos(a + 0.2) * 12, -4 + Math.sin(a + 0.2) * 12], '#fef3c7');
    }
    ball(17, -4, 13, accent);
    ball(21, -8, 2.4, '#0f172a');
  } else if (look === 'pulse') {
    box(-20, -10, 34, 13, 4, '#1e293b');
    box(13, -8, 20, 6, 2, '#cbd5e1');
    ctx.fillStyle = accent;
    for (const x of [-14, -7, 0, 7]) ctx.fillRect(x, -7, 4, 7);
  } else if (look === 'splitter') {
    box(-18, -10, 26, 13, 4, '#334155');
    for (const a of [-0.32, 0, 0.32]) {
      ctx.save();
      ctx.translate(6, -4);
      ctx.rotate(a);
      box(0, -2, 28, 4, 2, '#e2e8f0');
      ball(28, 0, 3, accent);
      ctx.restore();
    }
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
