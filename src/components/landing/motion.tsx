import React, { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { HeroPortrait } from '../HeroPortrait';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Writes how far the element has travelled up the screen to --p: 0 entering, 1 gone. */
export function useScrollProgress<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = (window.innerHeight - r.top) / (window.innerHeight + r.height);
      el.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(4));
    };
    const queue = () => {
      raf ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);
  return ref;
}

/** Slides its content up into place the first time it is seen. */
export const Reveal: React.FC<{ children: ReactNode; className?: string; delay?: number; tilt?: number }> = ({ children, className = '', delay = 0, tilt = 0 }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || seen) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '0px 0px -8% 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return (
    <div ref={ref} className={`reveal ${seen ? 'is-seen' : ''} ${className}`} style={{ transitionDelay: `${delay}ms`, '--tilt': `${tilt}deg` } as React.CSSProperties}>
      {children}
    </div>
  );
};

let curtainShown = false;

/** Two sheets of ice that part once, when the site is first opened. */
export const Curtain: React.FC = () => {
  const [open, setOpen] = useState(() => !curtainShown && !reducedMotion());
  useEffect(() => {
    curtainShown = true;
    const done = window.setTimeout(() => setOpen(false), 1700);
    return () => window.clearTimeout(done);
  }, []);
  if (!open) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      <div className="curtain-top absolute inset-x-0 top-0 h-[50.2%] bg-[linear-gradient(120deg,#7cc0ea,#b8c6f5)]" />
      <div className="curtain-bottom absolute inset-x-0 bottom-0 h-[50.2%] bg-[linear-gradient(120deg,#7cc0ea,#b8c6f5)]" />
      <div className="curtain-face absolute left-1/2 top-1/2 h-40 w-40 overflow-hidden rounded-full bg-[#1b4f87]">
        <HeroPortrait characterId="lofi_yeti" active />
      </div>
    </div>
  );
};
