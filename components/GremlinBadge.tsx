'use client';

import { useEffect, useRef } from 'react';
import { drawGremlin, hueForRacer } from '@/lib/draw';

/** A single static homunculus, used as an avatar on the draft board. */
export default function GremlinBadge({
  racerIndex,
  size = 44,
  crowned = false,
}: {
  racerIndex: number;
  size?: number;
  crowned?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawGremlin(ctx, {
      x: size / 2,
      y: size * (crowned ? 0.62 : 0.55),
      size: size * (crowned ? 0.24 : 0.28),
      hue: hueForRacer(racerIndex),
      t: racerIndex * 900,
      effort: 0.2,
      isLeader: crowned,
      finished: false,
      animate: false,
      label: '',
      maxX: size,
    });
  }, [racerIndex, size, crowned]);

  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}
