'use client';

import { useEffect, useRef } from 'react';

/** Canvas confetti, ~4 seconds, no dependencies. Skipped for reduced motion. */
export default function Confetti({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active || reducedMotion) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#7cff9b', '#b06cff', '#ffd65c', '#e9c4ff', '#5fe3c0'];
    const bits = Array.from({ length: 110 }, () => ({
      x: Math.random() * w,
      y: -20 - Math.random() * h * 0.7,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 1.6 + Math.random() * 2.6,
      r: 3 + Math.random() * 5,
      spin: (Math.random() - 0.5) * 0.25,
      a: Math.random() * Math.PI,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));

    let raf = 0;
    const started = Date.now();
    const draw = () => {
      const age = Date.now() - started;
      ctx.clearRect(0, 0, w, h);
      const fade = age > 3200 ? Math.max(0, 1 - (age - 3200) / 900) : 1;
      ctx.globalAlpha = fade;
      for (const b of bits) {
        b.x += b.vx;
        b.y += b.vy;
        b.a += b.spin;
        if (b.y > h + 20) {
          b.y = -20;
          b.x = Math.random() * w;
        }
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.a);
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.r / 2, -b.r / 2, b.r, b.r * 1.6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (age < 4200) raf = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, reducedMotion]);

  if (!active || reducedMotion) return null;
  return <canvas className="confetti" ref={ref} aria-hidden="true" />;
}
