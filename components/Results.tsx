'use client';

import Confetti from './Confetti';
import GremlinBadge from './GremlinBadge';
import type { RaceSim } from '@/lib/race';

export interface ResultsProps {
  managers: string[];
  sim: RaceSim;
  isHost: boolean;
  reducedMotion: boolean;
  onNewRace: () => void;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export default function Results({ managers, sim, isHost, reducedMotion, onNewRace }: ResultsProps) {
  const order = sim.finishOrder;
  const winner = order[0];
  const last = order[order.length - 1];

  return (
    <div className="results">
      <Confetti active reducedMotion={reducedMotion} />

      <header className="results-head">
        <p className="eyebrow">The vat has spoken</p>
        <h2>DRAFT ORDER</h2>
      </header>

      <ol className="board" aria-label="Draft order, first pick first">
        {order.map((racer, i) => {
          const pick = i + 1;
          const isWinner = racer === winner;
          const isLast = racer === last && order.length > 1;
          return (
            <li
              key={racer}
              className={`board-row${isWinner ? ' winner' : ''}${isLast ? ' abomination' : ''}`}
            >
              <span className="pick" aria-hidden="true">
                {pick}
              </span>
              <span className={`avatar${isLast && !reducedMotion ? ' dissolving' : ''}`}>
                <GremlinBadge racerIndex={racer} size={isWinner ? 56 : 44} crowned={isWinner} />
              </span>
              <span className="who">
                <span className="who-name">{managers[racer] ?? `Racer ${racer + 1}`}</span>
                <span className="who-sub">
                  {isWinner
                    ? 'Golden throne · 1.01 overall'
                    : isLast
                      ? 'THE ABOMINATION · dissolved back into the vat'
                      : `${ordinal(pick)} pick`}
                </span>
              </span>
              <span className="pick-label">{`PICK ${pick}`}</span>
            </li>
          );
        })}
      </ol>

      <div className="results-actions">
        {isHost ? (
          <button type="button" className="btn btn-primary" onClick={onNewRace}>
            Brew a new race
          </button>
        ) : (
          <p className="muted">Waiting for the commissioner to brew another batch…</p>
        )}
      </div>
    </div>
  );
}
