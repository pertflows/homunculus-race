'use client';

import { useEffect, useRef, useState } from 'react';
import type { CommentaryLine } from '@/lib/commentary';

export interface ChyronProps {
  lines: CommentaryLine[];
  /** epoch ms when elapsed = 0; null means "not started" */
  raceStartTime: number | null;
  fallback: string;
}

/**
 * Pinned ticker. Polls a cheap timer rather than re-rendering per frame — the
 * script is deterministic, so this stays in step on every device by itself.
 */
export default function Chyron({ lines, raceStartTime, fallback }: ChyronProps) {
  const [index, setIndex] = useState(-1);
  const indexRef = useRef(-1);

  useEffect(() => {
    setIndex(-1);
    indexRef.current = -1;
  }, [lines]);

  useEffect(() => {
    if (raceStartTime === null || lines.length === 0) return;
    const tick = () => {
      const elapsed = Date.now() - raceStartTime;
      let next = -1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].t <= elapsed) next = i;
        else break;
      }
      if (next !== indexRef.current) {
        indexRef.current = next;
        setIndex(next);
      }
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [lines, raceStartTime]);

  const line = index >= 0 ? lines[index] : null;
  const text = line ? line.text : fallback;

  return (
    <div className="chyron" role="status" aria-live="polite" aria-atomic="true">
      <span className="chyron-badge" aria-hidden="true">
        DR. BRUTUS
      </span>
      <p key={index} className={`chyron-text chyron-${line ? line.kind : 'idle'}`}>
        {text}
      </p>
    </div>
  );
}
