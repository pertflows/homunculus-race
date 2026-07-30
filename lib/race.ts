/**
 * The race is a pure function of (seed, racerCount). No frames are streamed:
 * the host broadcasts { seed, raceStartTime } and every device replays the
 * exact same scramble off its own clock.
 *
 * Drama rule: wobble and chaos jolts are multiplied by an envelope that decays
 * to zero as a racer approaches the portal, so leads swap wildly mid-race while
 * the finish order is always, provably, `finishOrder`.
 */

import { mulberry32, range, shuffled, type Rng } from './prng';

/** Countdown + join buffer between "host pressed START" and elapsed = 0. */
export const COUNTDOWN_MS = 4000;

/** How long results wait after the last racer lands before the board shows. */
export const RESULTS_DELAY_MS = 2600;

export interface Jolt {
  /** ms after start */
  t: number;
  /** ms duration */
  dur: number;
  /** signed track-fraction amplitude */
  amp: number;
}

export interface RaceSim {
  seed: number;
  count: number;
  /** manager indices, fastest first. finishOrder[0] gets the 1.01. */
  finishOrder: number[];
  /** rank[managerIndex] = 0-based finishing position */
  rank: number[];
  /** ms from start until manager i touches the portal */
  finishTime: number[];
  wobbleAmp: number[];
  wobbleFreq: number[];
  wobblePhase: number[];
  jolts: Jolt[][];
  /** ms until the last racer lands */
  duration: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function buildRace(seed: number, count: number): RaceSim {
  const n = Math.max(2, count);
  const rng: Rng = mulberry32(seed >>> 0);

  const indices: number[] = [];
  for (let i = 0; i < n; i++) indices.push(i);
  const finishOrder = shuffled(indices, rng);

  const rank = new Array<number>(n).fill(0);
  for (let r = 0; r < n; r++) rank[finishOrder[r]] = r;

  // Cumulative gaps guarantee finishTime is strictly increasing with rank,
  // so jitter can never quietly reorder two neighbours.
  const gapBudget = Math.min(760, 3100 / Math.max(1, n - 1));
  const finishTime = new Array<number>(n).fill(0);
  let t = 9700 + range(rng, 0, 420);
  for (let r = 0; r < n; r++) {
    finishTime[finishOrder[r]] = t;
    t += gapBudget * 0.4 + rng() * gapBudget * 0.6;
  }
  const duration = finishTime[finishOrder[n - 1]];

  const wobbleAmp: number[] = [];
  const wobbleFreq: number[] = [];
  const wobblePhase: number[] = [];
  const jolts: Jolt[][] = [];

  for (let i = 0; i < n; i++) {
    wobbleAmp.push(range(rng, 0.07, 0.19));
    // radians per ms — one lazy oscillation every ~2.5–6s
    wobbleFreq.push(range(rng, 0.0011, 0.0026));
    wobblePhase.push(range(rng, 0, Math.PI * 2));

    const mine: Jolt[] = [];
    const joltCount = 2 + (rng() < 0.35 ? 1 : 0);
    for (let j = 0; j < joltCount; j++) {
      const dur = range(rng, 900, 1800);
      mine.push({
        t: range(rng, 900, Math.max(1600, duration * 0.72)),
        dur,
        amp: range(rng, 0.05, 0.13) * (rng() < 0.5 ? -1 : 1),
      });
    }
    jolts.push(mine);
  }

  return {
    seed: seed >>> 0,
    count: n,
    finishOrder,
    rank,
    finishTime,
    wobbleAmp,
    wobbleFreq,
    wobblePhase,
    jolts,
    duration,
  };
}

/**
 * Track position of manager `i` at `elapsed` ms, in [0, 1].
 *
 * Because every deviation is scaled by (1 - p)^1.5 and the summed amplitudes
 * stay well under 1, position can only reach 1.0 at exactly p = 1 — i.e. at
 * `finishTime[i]`. Order in, order out.
 */
export function positionAt(sim: RaceSim, i: number, elapsed: number, reducedMotion = false): number {
  if (elapsed <= 0) return 0;
  const p = clamp(elapsed / sim.finishTime[i], 0, 1);
  if (reducedMotion || p >= 1) return p;

  const env = Math.pow(1 - p, 1.5);
  let d = sim.wobbleAmp[i] * Math.sin(elapsed * sim.wobbleFreq[i] + sim.wobblePhase[i]);

  const mine = sim.jolts[i];
  for (let j = 0; j < mine.length; j++) {
    const jolt = mine[j];
    const dt = elapsed - jolt.t;
    if (dt > 0 && dt < jolt.dur) {
      d += jolt.amp * Math.sin((Math.PI * dt) / jolt.dur);
    }
  }

  return clamp(p + d * env, 0, 1);
}

/** Manager indices ordered by who is furthest along right now. */
export function standingsAt(sim: RaceSim, elapsed: number, reducedMotion = false): number[] {
  const idx: number[] = [];
  for (let i = 0; i < sim.count; i++) idx.push(i);
  const pos = idx.map((i) => positionAt(sim, i, elapsed, reducedMotion));
  return idx.sort((a, b) => pos[b] - pos[a] || sim.finishTime[a] - sim.finishTime[b]);
}

export function leaderAt(sim: RaceSim, elapsed: number): number {
  let best = 0;
  let bestPos = -1;
  for (let i = 0; i < sim.count; i++) {
    const p = positionAt(sim, i, elapsed);
    if (p > bestPos) {
      bestPos = p;
      best = i;
    }
  }
  return best;
}

export interface LeadChange {
  t: number;
  taker: number;
  loser: number;
}

/** Sampled at a fixed step so every client finds the identical lead changes. */
export function leadChanges(sim: RaceSim): LeadChange[] {
  const out: LeadChange[] = [];
  const step = 200;
  let prev = leaderAt(sim, step);
  for (let t = step * 2; t < sim.duration * 0.94; t += step) {
    const cur = leaderAt(sim, t);
    if (cur !== prev) {
      out.push({ t, taker: cur, loser: prev });
      prev = cur;
    }
  }
  return out;
}

export function totalRaceMs(sim: RaceSim): number {
  return sim.duration + RESULTS_DELAY_MS;
}
