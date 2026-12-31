'use client';

/** Tiny WebAudio helper: tones for hearing games, noise for the hearing check. */

let sharedContext: AudioContext | null = null;

type AudioContextCtor = new () => AudioContext;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedContext) sharedContext = new Ctor();
    if (sharedContext.state === 'suspended') void sharedContext.resume();
    return sharedContext;
  } catch {
    return null;
  }
}

function tone(ctx: AudioContext, freq: number, startAt: number, durationS: number, volume: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const attack = 0.02;
  const release = 0.06;
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(volume, startAt + attack);
  gain.gain.setValueAtTime(volume, startAt + Math.max(attack, durationS - release));
  gain.gain.linearRampToValueAtTime(0, startAt + durationS);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + durationS + 0.05);
}

export function playTone(freq: number, durationMs = 500, volume = 0.4): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const start = ctx.currentTime + 0.05;
  tone(ctx, freq, start, durationMs / 1000, volume);
  // A second, softer harmonic makes the tone easy to hear on small speakers.
  tone(ctx, freq * 2, start, durationMs / 1000, volume * 0.18);
}

/** Call from a tap so the browser lets sounds play later. */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

/** Play a list of notes in order. Returns the total time in ms. */
export function playNotes(freqs: readonly number[], noteMs = 550, gapMs = 280, volume = 0.25): number {
  const ctx = getAudioContext();
  if (!ctx) return 0;
  const start = ctx.currentTime + 0.05;
  freqs.forEach((freq, i) => {
    tone(ctx, freq, start + (i * (noteMs + gapMs)) / 1000, noteMs / 1000, volume);
  });
  return freqs.length * (noteMs + gapMs);
}

export interface NoiseHandle {
  stop: () => void;
}

/** Looping soft noise at a chosen gain. Used for the Digits-in-Noise screen. */
export function startNoise(gainValue: number): NoiseHandle {
  const ctx = getAudioContext();
  if (!ctx) return { stop: () => undefined };
  const lengthS = 2;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * lengthS, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Low-level pink-ish noise: quieter high frequencies, more like a fan than static.
  let b0 = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.98 * b0 + white * 0.02;
    data[i] = (white * 0.35 + b0 * 2.2) * 0.5;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2000;
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, gainValue);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  return {
    stop: () => {
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        source.stop(ctx.currentTime + 0.3);
      } catch {
        // already stopped
      }
    },
  };
}

/** Noise gain for a given SNR in dB. Lower SNR = louder noise. */
export function noiseGainForSnr(snrDb: number): number {
  // Speech stays clearly above the noise at the starting levels.
  return Math.min(1.1, Math.max(0.02, 0.2 * Math.pow(10, -snrDb / 20)));
}
