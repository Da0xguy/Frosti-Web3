import { useSyncExternalStore } from 'react';
import type { ProgressionGameKey, RosterCharacterId } from '../types';
import { TAPE_STEPS, readTape, type Cue, type CueKind, type Tape } from '../data/tapes';
import { soundEngine } from './sound';

/* ---------- Listening to a run ---------- */

const CUES: Partial<Record<keyof typeof soundEngine, CueKind>> = {
  playPickup: 'coin', playChain: 'coin',
  playDash: 'move', playBoost: 'move', playNitro: 'move', playLand: 'move', playSkid: 'move',
  playPunch: 'strike', playSlash: 'strike', playBladeHit: 'strike', playClash: 'strike', playGunshot: 'strike', playBlaster: 'strike', playThrow: 'strike', playHit: 'strike',
  playExplosion: 'boom', playSlam: 'boom', playIceShatter: 'boom', playGrowl: 'boom',
  playLap: 'power', playEmote: 'power', playWellRitual: 'power',
};

let heard: { kind: CueKind; ms: number }[] = [];
let endedAt = 0;

// Every game already makes a sound for whatever happens, so those calls are the score. They are made even when muted.
const engine = soundEngine as unknown as Record<string, (...args: unknown[]) => void>;
for (const [name, kind] of Object.entries(CUES)) {
  const play = engine[name].bind(soundEngine);
  engine[name] = (...args) => {
    heard.push({ kind: args[0] === 'power' || args[0] === 'gem' ? 'power' : kind, ms: performance.now() });
    soundEngine.wakeSong(args[0] === 'power' || args[0] === 'gem' ? 'power' : kind);
    if (heard.length > 4000) heard = heard.slice(-3000);
    play(...args);
  };
}
const roundEnd = engine.playRoundEnd.bind(soundEngine);
engine.playRoundEnd = (...args) => {
  endedAt = performance.now();
  roundEnd(...args);
};

/** Everything heard in the run that just ended, placed between 0 and 1. */
export function takeCues(timeSec: number): Cue[] {
  const end = endedAt || performance.now();
  const span = Math.max(4, timeSec) * 1000;
  const cues = heard.filter((c) => c.ms <= end && c.ms > end - span).map((c) => ({ kind: c.kind, at: 1 - (end - c.ms) / span }));
  heard = [];
  endedAt = 0;
  return cues;
}

/* ---------- Playing it back ---------- */

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const PENTA = [0, 2, 4, 7, 9];

/** Each game has its own key, pace and four chords (scale degrees). */
const BANDS: Record<ProgressionGameKey, { bpm: number; root: number; chords: number[] }> = {
  frostwell3d: { bpm: 72, root: 130.8, chords: [3, 2, 1, 0] },
  buggy3d: { bpm: 86, root: 146.8, chords: [1, 4, 0, 5] },
  shooter3d: { bpm: 78, root: 116.5, chords: [5, 3, 0, 4] },
  beanRaid2d: { bpm: 82, root: 123.5, chords: [5, 1, 2, 5] },
  roomEscape2d: { bpm: 70, root: 110, chords: [1, 5, 3, 2] },
  glacierRun2d: { bpm: 88, root: 138.6, chords: [0, 5, 1, 4] },
};

/** Each hero plays their own instrument. */
const VOICES: Record<RosterCharacterId, { name: string; wave: OscillatorType; octave: number; hold: number; shine: number; bend: number }> = {
  lofi_yeti: { name: 'electric piano', wave: 'sine', octave: 2, hold: 0.9, shine: 0.3, bend: 0 },
  walrus: { name: 'tuba', wave: 'triangle', octave: 1, hold: 0.5, shine: 0.05, bend: -1 },
  ika: { name: 'plucked strings', wave: 'sawtooth', octave: 2, hold: 0.28, shine: 0.1, bend: 0 },
  sui_droplet: { name: 'water drops', wave: 'sine', octave: 4, hold: 0.22, shine: 0, bend: 5 },
  scallop: { name: 'music box', wave: 'sine', octave: 4, hold: 0.8, shine: 0.45, bend: 0 },
  cetus: { name: 'whale song', wave: 'triangle', octave: 2, hold: 1.3, shine: 0, bend: 2 },
  blub: { name: 'bubbles', wave: 'sine', octave: 2, hold: 0.2, shine: 0.1, bend: -7 },
  node_x: { name: 'chip synth', wave: 'square', octave: 2, hold: 0.24, shine: 0, bend: 0 },
};
export const heroInstrument = (hero: RosterCharacterId): string => VOICES[hero].name;

const eighth = (tape: Tape): number => 30 / BANDS[tape.game].bpm;
const songLength = (tape: Tape): number => TAPE_STEPS * eighth(tape);

function noise(ctx: BaseAudioContext, seconds: number, sample: () => number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = sample();
  return buffer;
}

/** Soft, slightly squashed sound of an old cassette. */
function cassette(ctx: BaseAudioContext): GainNode {
  const input = ctx.createGain();
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 4800;
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 5;
  const level = ctx.createGain();
  level.gain.value = 0.78;
  input.connect(warm).connect(squash).connect(level).connect(ctx.destination);
  return input;
}

function tone(ctx: BaseAudioContext, out: AudioNode, wave: OscillatorType, hz: number, at: number, hold: number, vol: number, bend = 0, cut = 0): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz * 2 ** (bend / 12), at);
  if (bend) osc.frequency.exponentialRampToValueAtTime(hz, at + Math.min(0.12, hold / 2));
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0002, at + hold);
  if (cut) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cut;
    osc.connect(lp).connect(gain);
  } else osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + hold + 0.02);
}

/** Lays out one pass of the song from `t0`. */
function playPass(ctx: BaseAudioContext, out: AudioNode, tape: Tape, t0: number, hiss: { hat: AudioBuffer; dust: AudioBuffer }): void {
  const band = BANDS[tape.game];
  const voice = VOICES[tape.hero];
  const step = eighth(tape);
  // Off-beats land late, which gives the lazy swing
  const at = (i: number) => t0 + i * step + (i % 2 ? step * 0.17 : 0);
  const hz = (semi: number) => band.root * 2 ** (semi / 12);
  const degree = (d: number) => MAJOR[d % 7] + 12 * Math.floor(d / 7);
  const burst = (when: number, freq: number, hold: number, vol: number) => {
    const src = ctx.createBufferSource();
    const hp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = hiss.hat;
    hp.type = 'highpass';
    hp.frequency.value = freq;
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.0002, when + hold);
    src.connect(hp).connect(gain).connect(out);
    src.start(when, 0, hold + 0.02);
  };
  const kick = (when: number, vol: number) => tone(ctx, out, 'sine', 48, when, 0.26, vol, 19);

  for (let bar = 0; bar < 4; bar++) {
    const chord = band.chords[bar];
    const s = bar * 8;
    for (const [i, d] of [0, 2, 4, 6].entries()) {
      tone(ctx, out, 'triangle', hz(degree(chord + d)), at(s) + i * 0.022, step * 6, 0.075, 0, 1300);
      tone(ctx, out, 'triangle', hz(degree(chord + d)), at(s + 5) + i * 0.014, step * 2.4, 0.045, 0, 1000);
    }
    tone(ctx, out, 'sine', hz(degree(chord) - 12), at(s), step * 3, 0.24);
    tone(ctx, out, 'sine', hz(degree(chord) - 12), at(s + 5), step * 2, 0.18);
    kick(at(s), 0.5);
    kick(at(s + 5), 0.36);
    for (const beat of [2, 6]) {
      burst(at(s + beat) + 0.012, 1300, 0.15, 0.17);
      tone(ctx, out, 'triangle', 190, at(s + beat) + 0.012, 0.09, 0.12);
    }
    for (let i = 0; i < 8; i++) burst(at(s + i), 7200, 0.045, i % 2 ? 0.03 : 0.05);
  }

  tape.notes.forEach((n, i) => {
    if (!n) return;
    const when = at(i);
    // The line drifts up and down on its own; busy moments push it higher
    const rung = n.height + [0, 2, 1, 3, 4, 2, 3, 1][(i + tape.notes.length * n.height) % 8];
    const pitch = hz(PENTA[rung % 5] + 12 * Math.floor(rung / 5)) * voice.octave / 2;
    const sing = (f: number, t: number, vol: number, hold = voice.hold) => {
      tone(ctx, out, voice.wave, f, t, hold, vol, voice.bend, voice.wave === 'sawtooth' || voice.wave === 'square' ? 1900 : 0);
      if (voice.shine) tone(ctx, out, 'sine', f * 4, t, hold * 0.35, vol * voice.shine);
    };
    if (n.kind === 'coin') sing(pitch * 2, when, 0.12);
    else if (n.kind === 'move') sing(pitch, when, 0.14, voice.hold * 1.3);
    else if (n.kind === 'strike') {
      sing(pitch, when, 0.15);
      sing(pitch * 1.5, when + step / 2, 0.08);
    } else if (n.kind === 'boom') {
      kick(when, 0.42);
      sing(pitch / 2, when, 0.18, voice.hold * 1.6);
    } else for (let k = 0; k < 4; k++) sing(hz(PENTA[k] + 24) * voice.octave / 2, when + k * step / 4, 0.09);
  });

  const dust = ctx.createBufferSource();
  const level = ctx.createGain();
  dust.buffer = hiss.dust;
  dust.loop = true;
  level.gain.value = 0.16;
  dust.connect(level).connect(out);
  dust.start(t0);
  dust.stop(t0 + songLength(tape));
}

const makeHiss = (ctx: BaseAudioContext) => ({
  hat: noise(ctx, 0.3, () => Math.random() * 2 - 1),
  // Mostly hiss, with the odd crackle
  dust: noise(ctx, 3.1, () => (Math.random() < 0.0003 ? (Math.random() - 0.5) * 1.4 : (Math.random() - 0.5) * 0.035)),
});

let ctx: AudioContext | null = null;
let hiss: ReturnType<typeof makeHiss> | null = null;
let deck: { out: GainNode; timer: number; code: string } | null = null;
/** What is playing, and which step it is on. */
let now: { code: string | null; step: number } = { code: null, step: -1 };
const listeners = new Set<() => void>();
const tell = (next: typeof now) => {
  if (next.code === now.code && next.step === now.step) return;
  now = next;
  listeners.forEach((l) => l());
};

export function stopTape(code?: string): void {
  if (!deck || !ctx || (code && deck.code !== code)) return;
  window.clearInterval(deck.timer);
  const { out } = deck;
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  window.setTimeout(() => out.disconnect(), 400);
  deck = null;
  tell({ code: null, step: -1 });
}

/** Loops the tape until it is stopped. Call from a tap: browsers keep audio locked until then. */
export function playTape(code: string): void {
  const tape = readTape(code);
  if (!tape) return;
  stopTape();
  const Audio = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Audio) return;
  ctx ??= new Audio();
  void ctx.resume();
  hiss ??= makeHiss(ctx);
  soundEngine.stopMusic(true);
  const live = ctx;
  const sounds = hiss;
  const out = cassette(live);
  const length = songLength(tape);
  const start = live.currentTime + 0.12;
  let passes = 0;
  const feed = () => {
    while (start + passes * length < live.currentTime + 1.5) playPass(live, out, tape, start + passes++ * length, sounds);
    const into = live.currentTime - start;
    tell({ code, step: into < 0 ? 0 : Math.floor(into / eighth(tape)) % TAPE_STEPS });
  };
  deck = { out, code, timer: window.setInterval(feed, 60) };
  feed();
}

export function useTapeDeck(): { code: string | null; step: number } {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => now);
}

/** The song twice through as a sound file. */
export async function recordTape(code: string): Promise<Blob | null> {
  const tape = readTape(code);
  if (!tape) return null;
  const rate = 44100;
  const length = songLength(tape);
  const studio = new OfflineAudioContext(1, Math.ceil(rate * (length * 2 + 1.2)), rate);
  const out = cassette(studio);
  const sounds = makeHiss(studio);
  playPass(studio, out, tape, 0, sounds);
  playPass(studio, out, tape, length, sounds);
  const pcm = (await studio.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([view.buffer], { type: 'audio/wav' });
}
