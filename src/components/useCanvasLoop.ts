import { useEffect, useRef, type RefObject } from 'react';

export type CanvasDraw = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  dt: number
) => void;

/**
 * Drives a DPR-aware canvas in CSS pixels. Pauses while off-screen and holds a
 * single still frame when the visitor prefers reduced motion.
 */
export function useCanvasLoop(draw: CanvasDraw): RefObject<HTMLCanvasElement | null> {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const repaintRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let visible = false;
    let last = 0;
    let time = 1;

    const paint = (dt: number) => {
      if (!visible) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawRef.current(ctx, w, h, time, dt);
    };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      paint(dt);
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      last = 0;
      // Off-screen pictures give their memory back, which older phones run out of
      if (!visible) canvas.width = canvas.height = 0;
      else if (reduced.matches) paint(0);
      else raf = requestAnimationFrame(tick);
    };
    repaintRef.current = () => {
      if (reduced.matches) paint(0);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }, { rootMargin: '120px' });
    io.observe(canvas);
    const ro = new ResizeObserver(() => paint(0));
    ro.observe(canvas);
    reduced.addEventListener('change', sync);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      reduced.removeEventListener('change', sync);
      repaintRef.current = null;
    };
  }, []);

  // Prop changes still show up while motion is reduced
  useEffect(() => {
    repaintRef.current?.();
  });

  return canvasRef;
}
