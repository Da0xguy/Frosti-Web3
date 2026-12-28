import type { LevelThemeSpec } from '../types';
import { drawPowerUpIcon } from '../lib/stickmanRenderer';
import { pickLabel, type RaceFeature } from './raceTracks';
import type { Spot } from './roadView';

type Ctx = CanvasRenderingContext2D;

function shape(ctx: Ctx, pts: number[], fill: string, stroke?: string): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!stroke) return;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

/** Things on the road, seen from the chase camera. */
/** One colour per lane, so a row of boxes reads from far off. */
export const BOX_TONES = ['#0ea5e9', '#e879f9', '#f59e0b', '#22c55e'];

export function drawRoadFeature(ctx: Ctx, f: RaceFeature, p: Spot, t: number, theme: LevelThemeSpec, live: boolean, roll: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.k, p.k);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  const shadow = (w: number) => {
    ctx.fillStyle = 'rgba(2,8,23,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 1, w, w * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (f.kind === 'coin') {
    ctx.scale(0.3 + Math.abs(Math.cos(t * 4 + f.x * 0.02)) * 0.7, 1);
    for (const [r, c] of [[17, '#92400e'], [15, '#fbbf24'], [9, '#fef3c7']] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (f.kind === 'power' && f.power) {
    shadow(24);
    const beam = ctx.createLinearGradient(0, -230, 0, 0);
    beam.addColorStop(0, 'rgba(125,211,252,0)');
    beam.addColorStop(1, 'rgba(125,211,252,0.42)');
    ctx.fillStyle = beam;
    ctx.fillRect(-22, -230, 44, 230);
    ctx.scale(1.5, 1.5);
    drawPowerUpIcon(ctx, f.power, 0, -30, t);
  } else if (f.kind === 'box') {
    shadow(30);
    const up = -44 + Math.sin(t * 3 + f.lane) * 5;
    ctx.fillStyle = BOX_TONES[f.lane % 4];
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-28, up - 28, 56, 56, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, up + 16);
  } else if (f.kind === 'rock') {
    shadow(46);
    shape(ctx, [-42, 0, -36, -32, -14, -62, 8, -52, 24, -66, 40, -26, 44, 0], '#5b86b8', '#0f2440');
    shape(ctx, [-42, 0, -36, -32, -14, -62, -6, -28, -16, 0], '#a9d4f5');
    shape(ctx, [8, -52, 24, -66, 40, -26, 22, -30], '#dff2ff');
    shape(ctx, [-14, -62, 8, -52, 2, -34, -6, -28], '#eef9ff');
  } else if (f.kind === 'barrel') {
    shadow(34);
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#431407';
    ctx.beginPath();
    if (f.roam) ctx.roundRect(-36, -46, 72, 46, 16);
    else ctx.roundRect(-24, -62, 48, 62, 10);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#fde047';
    if (f.roam) {
      // Hazard stripes tumble as it rolls across
      const r = ((roll * 26) % 30 + 30) % 30;
      for (let x = -66 + r; x < 40; x += 30) shape(ctx, [x, 0, x + 13, 0, x + 27, -46, x + 14, -46], '#fde047');
    } else {
      ctx.fillRect(-26, -46, 52, 9);
      ctx.fillRect(-26, -22, 52, 9);
    }
    ctx.restore();
  } else if (f.kind === 'log') {
    ctx.fillStyle = 'rgba(2,8,23,0.35)';
    ctx.fillRect(-50, -2, 100, 6);
    ctx.fillStyle = '#7c4a25';
    ctx.fillRect(-49, -28, 98, 28);
    ctx.fillStyle = '#5b3417';
    for (let i = 0; i < 4; i++) ctx.fillRect(-44 + i * 25, -18 + (i % 2) * 8, 17, 3);
    ctx.fillStyle = theme.groundHex;
    ctx.fillRect(-49, -31, 98, 8);
  } else if (f.kind === 'boost') {
    // Painted on the road, so it lies flat
    ctx.scale(1, 0.34);
    ctx.fillStyle = 'rgba(8,47,73,0.88)';
    ctx.fillRect(-42, -66, 84, 132);
    for (let i = 0; i < 3; i++) {
      const y = 44 - i * 44;
      shape(ctx, [-30, y + 12, 0, y - 16, 30, y + 12, 30, y - 6, 0, y - 34, -30, y - 6], (t * 5 + 3 - i) % 3 < 1 ? '#e0fbff' : '#06b6d4');
    }
  } else if (f.kind === 'pick') {
    const good = (f.value ?? 0) > 0;
    const glow = 0.5 + Math.sin(t * 5) * 0.08;
    const g = ctx.createLinearGradient(0, -170, 0, 0);
    g.addColorStop(0, good ? `rgba(56,189,248,${glow + 0.25})` : `rgba(244,63,94,${glow + 0.25})`);
    g.addColorStop(1, good ? `rgba(14,116,214,${glow - 0.2})` : `rgba(190,18,60,${glow - 0.2})`);
    ctx.fillStyle = g;
    ctx.fillRect(-91, -170, 182, 170);
    ctx.fillStyle = '#e2e8f0';
    for (const x of [-95, 85]) ctx.fillRect(x, -178, 10, 178);
    ctx.fillStyle = good ? '#e0f2fe' : '#ffe4e6';
    ctx.fillRect(-95, -182, 190, 12);
    ctx.textAlign = 'center';
    ctx.lineWidth = 12;
    ctx.strokeStyle = good ? '#0c4a6e' : '#881337';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 82px Oxanium, sans-serif';
    ctx.strokeText(pickLabel(f), 0, -58);
    ctx.fillText(pickLabel(f), 0, -58);
  } else if (f.kind === 'gate') {
    for (const [w, c] of [[15, `rgba(232,121,249,${0.35 + Math.sin(t * 7) * 0.15})`], [7, '#e879f9'], [2.5, '#ffffff']] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, -58, 58, Math.PI * 0.86, Math.PI * 2.14);
      ctx.stroke();
    }
  } else if (f.kind === 'vent') {
    ctx.fillStyle = '#1c1917';
    ctx.strokeStyle = live ? '#fb923c' : '#7c2d12';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -2, 38, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (live) {
      for (let i = 0; i < 8; i++) {
        const u = (t * 2.4 + i / 8) % 1;
        ctx.fillStyle = i % 2 ? `rgba(255,150,60,${0.6 * (1 - u)})` : `rgba(255,236,190,${0.6 * (1 - u)})`;
        ctx.beginPath();
        ctx.arc(Math.sin(i * 2 + t * 5) * 14, -8 - u * 170, 13 + u * 24, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Oil on the road, seen nearly edge on. */
export function drawSlick(ctx: Ctx, p: Spot, t: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.k * 1.5, p.k * 1.5);
  ctx.fillStyle = '#0b0a1a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 40, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(24, 4, 18, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(-26, -2, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ['#a78bfa', '#38bdf8', '#f472b6'].forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.ellipse(-4 + i * 3, -1, 28 - i * 8, 5.4 - i * 1.4, 0, t + i, t + i + 3.4);
    ctx.stroke();
  });
  ctx.restore();
}

/** The plow blade pokes out on both sides of the buggy. */
export function drawPlow(ctx: Ctx): void {
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-84, -34);
  ctx.quadraticCurveTo(0, -46, 84, -34);
  ctx.lineTo(74, -2);
  ctx.lineTo(-74, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawMine(ctx: Ctx, p: Spot, t: number): void {
  const on = Math.sin(t * 12) > 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.k * 1.4, p.k * 1.4);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = on ? '#67e8f9' : '#0e7490';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -9, 14, Math.PI, 0);
  ctx.lineTo(20, 0);
  ctx.lineTo(-20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = on ? '#cffafe' : '#155e75';
  ctx.beginPath();
  ctx.arc(0, -13, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
