/**
 * The announcer. Entirely local, entirely deterministic — same seed + same
 * names + same finish order produces the identical script on every phone, so
 * the chyron never has to be broadcast.
 *
 * Voice: mad alchemist doing play-by-play. Guardrails: PG-13, and the roast
 * targets somebody's drafting or their gremlin — never who they are.
 */

import { mulberry32, pick, type Rng } from './prng';
import { leadChanges, standingsAt, type RaceSim } from './race';

export type LineKind = 'intro' | 'mid' | 'lead' | 'finale';

export interface CommentaryLine {
  /** ms relative to raceStartTime; negative values land during the countdown */
  t: number;
  text: string;
  kind: LineKind;
}

export const MAX_LINE_CHARS = 139;

const INTROS = [
  'Welcome to the vat, you beautiful failures! {name}, your creature is already leaking.',
  'The gremlins are bubbling, the portal is humming, and {name} is arguing with a puddle.',
  'LADIES, GENTLEMEN, ALCHEMICAL ABOMINATIONS — tonight the draft order is decided by GOO!',
  'I grew these homunculi in a bathtub and one of them belongs to {name}. Condolences.',
  '{name} paid extra for a homunculus with legs. It has three. None of them match.',
  'Tonight {name} and {name2} settle it the old way: tiny screaming men and a glowing hole.',
  'Every creature here has your face and none of them have your consent. LET US RACE.',
  'Vats open, portal lit, {name} already stretching a muscle they do not have.',
  'The lab is sealed, the goo is warm, and {name2} has bet everything on a blob.',
  'One race. One portal. One very upsetting smell. Good luck, {name}.',
];

const MIDS = [
  "{name}'s homunculus just tried to eat the lane marker. It is going great.",
  '{name} is moving like someone who drafted a kicker in the second round.',
  "That's a beautiful gallop from {name}! If you squint! In the dark!",
  '{name2} is gaining on {name}, propelled entirely by spite and vat runoff.',
  "{name}'s gremlin stopped to admire its reflection. There is no reflection.",
  'SCIENTIFICALLY SPEAKING, {name} is doing a bad job.',
  '{name} surges! The lab notes said that was impossible! THE NOTES ARE ON FIRE!',
  "{name}'s creature has one snaggle tooth and zero plan.",
  '{name} is running like the portal owes them money.',
  "I have seen faster mold. I GREW faster mold. Look alive, {name}!",
  '{name} just elbowed {name2}. In a race. With no rules. Legal. Beautiful.',
  "{name}'s homunculus is flailing so hard it is generating a small breeze.",
  'The vat gave {name} extra limbs and every one of them points the wrong way.',
  '{name} slips on their own residue! CLASSIC {name}!',
  'Somebody please tell {name} that the portal is the GLOWING one.',
  "{name}'s entire strategy is additional screaming. It appears to be working.",
  '{name2} has given up steering and is now simply vibing toward destiny.',
  'Blistering pace from {name}! Blisters everywhere, actually. Everywhere.',
  '{name} takes the inside lane! There are no lanes! ANARCHY!',
  '{name} has not moved this fast since the last waiver wire.',
  "{name}'s gremlin looked directly at me. I did not enjoy that.",
  '{name} has begun eating the track. Not tactically. Just eating it.',
  '{name} accelerates! Something detached! We are not going back for it!',
  "The googly eyes on {name}'s creature point at two different futures.",
  '{name} is stuck to the floor. Chemistry remains undefeated.',
  'I would like to formally apologize to {name} for what I mixed into that vat.',
  '{name} and {name2} are neck and neck, assuming those qualify as necks.',
  "{name}'s homunculus hiccuped and gained four feet of track. SCIENCE!",
  '{name} is being outrun by a creature that is sixty percent soup.',
  'MID-RACE UPDATE: {name} is still terrible. Back to you, who is also me.',
  "{name}'s gremlin has developed strong opinions about the salary cap.",
  "Fun fact: {name}'s creature is legally classified as a smoothie in nine states.",
  '{name} tumbles! Rolls! Continues! The vat provides!',
  'Watch {name2} squeeze past {name} like a trade deadline nobody approved.',
  '{name} is drafting a comeback and misspelling it.',
  "That noise was {name}'s homunculus. That smell is also {name}'s homunculus.",
  '{name} pulls a move I can only describe as legally distinct from running.',
  '{name} is halfway there and has already blamed the commissioner.',
  '{name2} sneaks by while {name} negotiates with a bubble.',
  'The portal flickers and {name} flinches. Bad look for a future general manager.',
];

const LEADS = [
  '{name} SNATCHES THE LEAD from {name2}! The vat is screaming! I am screaming!',
  'LEAD CHANGE! {name} slithers past {name2} and I have never been prouder of a blob.',
  '{name} is in front now, and {name2} is in front of a therapist later.',
  '{name2} loses the lead to {name}. Somewhere a draft board quietly weeps.',
  'NEW LEADER: {name}! {name2} has been formally demoted to scenery!',
  '{name} takes it! {name2} is now just a very fast bystander!',
  'OH! {name} bursts past {name2} in a cloud of glowing regret!',
  '{name} leads, {name2} trails, and the portal does not care. IT NEVER DID.',
];

const WINS = [
  '{name} HITS THE PORTAL FIRST! Number one overall pick, you glorious puddle!',
  'IT IS {name}! First into the portal, first on the clock. Draft accordingly, monster.',
  '{name} wins! The vat has spoken and the vat picks FIRST!',
  '{name} takes the golden throne and the 1.01. Nobody is happy about this except {name}.',
  'PORTAL BREACHED BY {name}! Pick number one belongs to that lumpy little freak.',
  '{name} crosses first! Enjoy the right to overthink one pick for six entire hours.',
  '{name} claims number one overall! The homunculus has been promoted to management.',
  'Winner: {name}. The portal glows, the vat sulks, and the draft begins.',
];

const LASTS = [
  '{name} dissolves back into the vat. Last across, last on the clock. Enjoy the leftovers.',
  '{name} finishes dead last and is hereby THE ABOMINATION. Picks last. Earned it.',
  'The vat reclaims {name}. Bubble, bubble, pick last, trouble.',
  '{name} came in last and is soup again. Soup drafts at the very end.',
  'Dead last: {name}. Reabsorbed, reprocessed, and repicking after literally everyone.',
  '{name} is dissolved, dishonored, and drafting dead last. The circle of goo.',
  '{name} placed last, which in this laboratory means you become the next batch.',
  'Last place {name} returns to the vat. Your pick happens whenever we remember you.',
];

const BOARDS = [
  'The draft board is SET. No appeals. No recounts. The goo is final.',
  'Order locked. Print it, frame it, cry about it.',
  'That is your draft order, commissioners. The vat does not take feedback.',
  'Board is final. Go be spectacularly bad at fantasy football.',
];

function fill(template: string, primary: string, secondary: string): string {
  const text = template.split('{name2}').join(secondary).split('{name}').join(primary);
  return text.length > MAX_LINE_CHARS ? text.slice(0, MAX_LINE_CHARS - 1).trimEnd() + '…' : text;
}

/** Pick a target and a foil, biased toward whoever is interesting right now. */
function targets(sim: RaceSim, t: number, rng: Rng, avoid: number): [number, number] {
  const order = standingsAt(sim, Math.max(t, 1));
  const n = order.length;
  const slice = Math.max(1, Math.ceil(n / 3));

  const roll = rng();
  let primary: number;
  if (roll < 0.4) primary = order[Math.floor(rng() * slice)];
  else if (roll < 0.8) primary = order[n - 1 - Math.floor(rng() * slice)];
  else primary = order[Math.floor(rng() * n)];

  if (n > 2 && primary === avoid) {
    primary = order[(order.indexOf(primary) + 1 + Math.floor(rng() * (n - 1))) % n];
  }

  const at = order.indexOf(primary);
  // Foil is usually the racer immediately alongside, which reads as a duel.
  const neighbour = rng() < 0.7 ? order[at + (rng() < 0.5 ? -1 : 1)] : undefined;
  let secondary = neighbour;
  if (secondary === undefined || secondary === primary) {
    secondary = order[(at + 1 + Math.floor(rng() * (n - 1))) % n];
  }
  return [primary, secondary];
}

export function buildCommentary(seed: number, names: readonly string[], sim: RaceSim): CommentaryLine[] {
  // Separate stream so tweaking race physics never reshuffles the jokes.
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const name = (i: number) => names[i] ?? `Racer ${i + 1}`;
  const lines: CommentaryLine[] = [];

  // --- pre-race -----------------------------------------------------------
  {
    const [a, b] = targets(sim, 1, rng, -1);
    lines.push({ t: -3300, text: fill(pick(INTROS, rng), name(a), name(b)), kind: 'intro' });
  }

  // --- mid-race -----------------------------------------------------------
  const midCount = 6 + Math.floor(rng() * 3); // 6–8
  const first = 900;
  const last = Math.max(first + 1200, sim.duration - 900);
  const slot = (last - first) / midCount;
  const usedTemplates = new Set<string>();
  let lastPrimary = -1;

  for (let k = 0; k < midCount; k++) {
    const t = Math.round(first + slot * k + rng() * slot * 0.6);
    const [a, b] = targets(sim, t, rng, lastPrimary);
    lastPrimary = a;

    let template = pick(MIDS, rng);
    for (let tries = 0; tries < 6 && usedTemplates.has(template); tries++) template = pick(MIDS, rng);
    usedTemplates.add(template);

    lines.push({ t, text: fill(template, name(a), name(b)), kind: 'mid' });
  }

  // --- lead change callout ------------------------------------------------
  const changes = leadChanges(sim);
  if (changes.length > 0) {
    // Prefer a swap in the middle of the race, where it stings most.
    const mid = changes.filter((c) => c.t > sim.duration * 0.25 && c.t < sim.duration * 0.85);
    const chosen = (mid.length ? mid : changes)[Math.floor(rng() * (mid.length ? mid.length : changes.length))];
    lines.push({
      t: chosen.t,
      text: fill(pick(LEADS, rng), name(chosen.taker), name(chosen.loser)),
      kind: 'lead',
    });
  }

  // --- finale -------------------------------------------------------------
  const winner = sim.finishOrder[0];
  const loser = sim.finishOrder[sim.finishOrder.length - 1];
  lines.push({ t: sim.duration + 300, text: fill(pick(WINS, rng), name(winner), name(loser)), kind: 'finale' });
  lines.push({ t: sim.duration + 2000, text: fill(pick(LASTS, rng), name(loser), name(winner)), kind: 'finale' });
  lines.push({ t: sim.duration + 3600, text: fill(pick(BOARDS, rng), name(winner), name(loser)), kind: 'finale' });

  lines.sort((a, b) => a.t - b.t);

  // Keep the chyron readable: never two lines inside 750ms.
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].t - lines[i - 1].t < 750) lines[i].t = lines[i - 1].t + 750;
  }
  return lines;
}

/** The line that should be on screen at `elapsed`, or null before the first. */
export function lineAt(lines: readonly CommentaryLine[], elapsed: number): CommentaryLine | null {
  let out: CommentaryLine | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].t <= elapsed) out = lines[i];
    else break;
  }
  return out;
}
