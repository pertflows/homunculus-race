'use client';

import { useEffect, useRef } from 'react';
import * as audio from '@/lib/audio';
import {
  drawBackdrop,
  drawCountdown,
  drawGremlin,
  drawLanes,
  drawPortal,
  drawVat,
  geometry,
  hueForRacer,
} from '@/lib/draw';
import { positionAt, type RaceSim } from '@/lib/race';

export interface RaceCanvasProps {
  managers: string[];
  /** null while in the lobby — everyone idles at their vat */
  sim: RaceSim | null;
  /** epoch ms when elapsed = 0; null in the lobby */
  raceStartTime: number | null;
  reducedMotion: boolean;
  soundOn: boolean;
}

export default function RaceCanvas({ managers, sim, raceStartTime, reducedMotion, soundOn }: RaceCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Live props for the animation loop, so it never needs to be torn down.
  const propsRef = useRef({ managers, sim, raceStartTime, reducedMotion, soundOn });
  propsRef.current = { managers, sim, raceStartTime, reducedMotion, soundOn };

  const lastBeepRef = useRef<number>(99);
  const chordPlayedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let cssW = 0;
    let cssH = 0;

    const resize = () => {
      // Measure the wrapper only. The canvas is absolutely positioned so it
      // can never feed its own size back into the layout.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = Math.max(220, Math.round(wrap.clientWidth));
      cssH = Math.max(120, Math.round(wrap.clientHeight));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let laneCount = managers.length;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const p = propsRef.current;
      const names = p.managers;
      const n = Math.max(1, names.length);
      if (n !== laneCount) {
        laneCount = n;
        resize();
      }

      const now = Date.now();
      const elapsed = p.raceStartTime === null ? 0 : now - p.raceStartTime;
      const animate = !p.reducedMotion;
      const clock = animate ? now : 0;

      const geo = geometry(cssW, cssH, n);
      drawBackdrop(ctx, cssW, cssH);
      drawLanes(ctx, cssW, cssH, n, geo);
      drawVat(ctx, cssH, geo, clock, animate);
      drawPortal(ctx, cssW, cssH, geo, clock, animate);

      const size = Math.max(7, Math.min(30, geo.laneH * 0.34));
      const labelMaxX = cssW - 4;
      const span = geo.endX - geo.startX;

      // Leader by current position; ties fall to the eventual winner.
      let leader = -1;
      let leaderPos = -1;
      const positions: number[] = [];
      for (let i = 0; i < n; i++) {
        const pos = p.sim && elapsed > 0 ? positionAt(p.sim, i, elapsed, p.reducedMotion) : 0;
        positions.push(pos);
        if (pos > leaderPos) {
          leaderPos = pos;
          leader = i;
        }
      }

      for (let i = 0; i < n; i++) {
        const pos = positions[i];
        const finished = !!p.sim && pos >= 1;
        drawGremlin(ctx, {
          x: geo.startX + pos * span,
          y: geo.padY + (i + 0.5) * geo.laneH,
          size,
          hue: hueForRacer(i),
          t: clock + i * 311,
          effort: p.sim && elapsed > 0 && !finished ? 1 : 0.25,
          isLeader: !!p.sim && elapsed > 0 && i === leader && leaderPos > 0,
          finished,
          animate,
          label: names[i] ?? `Racer ${i + 1}`,
          maxX: labelMaxX,
          place: finished && p.sim ? p.sim.rank[i] + 1 : undefined,
        });
      }

      // Countdown overlay + audio cues.
      if (p.raceStartTime !== null && elapsed < 0) {
        const secs = Math.ceil(-elapsed / 1000);
        const label = secs > 3 ? 'GET READY' : String(Math.min(3, secs));
        const frac = 1 - ((-elapsed % 1000) / 1000);
        drawCountdown(ctx, cssW, cssH, label, animate ? frac : 0.6);
        if (p.soundOn && secs <= 3 && secs !== lastBeepRef.current) {
          lastBeepRef.current = secs;
          audio.beep(false);
        }
      } else if (p.raceStartTime !== null && elapsed >= 0 && elapsed < 700) {
        drawCountdown(ctx, cssW, cssH, 'GO', 1 - elapsed / 700);
        if (p.soundOn && lastBeepRef.current !== 0) {
          lastBeepRef.current = 0;
          audio.beep(true);
        }
      }

      if (p.sim && elapsed > p.sim.duration && !chordPlayedRef.current) {
        chordPlayedRef.current = true;
        if (p.soundOn) audio.finishChord();
      }
      if (!p.sim) {
        chordPlayedRef.current = false;
        lastBeepRef.current = 99;
      }
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // The loop reads everything through propsRef; it only restarts on remount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Homunculus race track with ${managers.length} lanes`}
      />
    </div>
  );
}
