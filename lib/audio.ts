/** Tiny WebAudio blips. No assets, no downloads, muted-by-default-friendly. */

let ctx: AudioContext | null = null;
let muted = false;

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(value: boolean) {
  muted = value;
  if (!value) context();
}

export function isMuted(): boolean {
  return muted;
}

function tone(freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'square') {
  const ac = context();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  amp.gain.setValueAtTime(0.0001, ac.currentTime + start);
  amp.gain.exponentialRampToValueAtTime(gain, ac.currentTime + start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur + 0.04);
}

/** Countdown tick: 3, 2, 1 low then GO high. */
export function beep(high = false) {
  tone(high ? 780 : 420, 0, high ? 0.28 : 0.12, 0.08, high ? 'sawtooth' : 'square');
}

/** Finish chord — a queasy little fanfare. */
export function finishChord() {
  const notes = [392, 494, 587, 784];
  notes.forEach((f, i) => tone(f, i * 0.07, 0.55, 0.06, 'triangle'));
}

export function blip() {
  tone(240, 0, 0.06, 0.05, 'square');
}

/** Must be called from a user gesture on iOS before anything will sound. */
export function unlock() {
  context();
}
