export type VoiceLocale = 'en' | 'hi';

/** Default speaking rate: a little slower than normal (0.85×). */
export const DEFAULT_SPEECH_RATE = 0.85;
export const DEFAULT_VOLUME = 1;
export const MIN_SPEECH_RATE = 0.6;
export const MAX_SPEECH_RATE = 1.3;

export function clampSpeechRate(rate: number): number {
  return Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate));
}

export function clampVolume(volume: number): number {
  return Math.min(1, Math.max(0, volume));
}

export function localeTag(locale: VoiceLocale): string {
  return locale === 'hi' ? 'hi-IN' : 'en-IN';
}

/**
 * Friendly voice names, best first. A warm, calm voice sounds kinder to older
 * listeners than a flat or robotic system voice.
 */
export const PREFERRED_VOICES: Record<VoiceLocale, readonly string[]> = {
  en: [
    'Tara',
    'Microsoft Neerja',
    'Microsoft Heera',
    'Samantha',
    'Karen',
    'Moira',
    'Fiona',
    'Google UK English Female',
    'Google US English',
    'Veena',
    'Rishi',
    'Daniel',
    'Alex',
  ],
  hi: ['Lekha', 'Swara', 'Madhuri', 'Kalpana', 'Heera', 'Veena', 'Google हिन्दी'],
};

/** Character and novelty voices that sound silly or harsh for a calm guide. */
const NOVELTY_VOICE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;

export interface VoiceLike {
  name: string;
  lang: string;
}

/** Picks the friendliest voice for a locale from the voices the device lists. */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], locale: VoiceLocale): T | undefined {
  const tag = localeTag(locale).toLowerCase();
  const prefix = locale === 'hi' ? 'hi' : 'en';
  const sameLang = voices.filter((v) => !NOVELTY_VOICE.test(v.name));
  for (const wanted of PREFERRED_VOICES[locale]) {
    const hit = sameLang.find((v) => v.name.toLowerCase().startsWith(wanted.toLowerCase()));
    if (hit && (hit.lang.toLowerCase() === tag || hit.lang.toLowerCase().startsWith(prefix))) return hit;
  }
  for (const wanted of PREFERRED_VOICES[locale]) {
    const hit = sameLang.find((v) => v.name.toLowerCase().includes(wanted.toLowerCase()));
    if (hit) return hit;
  }
  return (
    sameLang.find((v) => v.lang.toLowerCase() === tag) ??
    sameLang.find((v) => v.lang.toLowerCase().startsWith(prefix))
  );
}

export interface SpeakOptions {
  locale: VoiceLocale;
  rate?: number;
  volume?: number;
  onEnd?: () => void;
  onError?: () => void;
}

export interface Speaker {
  readonly available: boolean;
  speak(text: string, options: SpeakOptions): void;
  stop(): void;
}

/**
 * Browser TTS through the Web Speech API. Hindi uses hi-IN when the device has
 * a Hindi voice; otherwise the browser falls back to its default voice.
 *
 * Chrome on macOS sometimes drops a speak() call that comes in the same tick as
 * cancel(). So every sentence goes through one small queue: cancel first, then
 * speak a moment later. If the voice list has not loaded yet, wait for it.
 */
export function createWebSpeaker(): Speaker {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      available: false,
      speak: (_text, options) => options.onError?.(),
      stop: () => undefined,
    };
  }
  const synth = window.speechSynthesis;
  // Ask for the voice list early so the first sentence already has a friendly voice.
  try {
    synth.getVoices();
  } catch {
    // ignore
  }

  interface ActiveSpeech {
    utterance: SpeechSynthesisUtterance;
    locale: VoiceLocale;
    options: SpeakOptions;
    started: boolean;
    settled: boolean;
  }

  let active: ActiveSpeech | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (retryTimer !== null) clearTimeout(retryTimer);
    if (safetyTimer !== null) clearTimeout(safetyTimer);
    retryTimer = null;
    safetyTimer = null;
  };

  const settle = (state: ActiveSpeech, ok: boolean) => {
    if (state.settled) return;
    state.settled = true;
    if (active === state) {
      clearTimers();
      active = null;
    }
    if (ok) state.options.onEnd?.();
    else state.options.onError?.();
  };

  const speakNow = (state: ActiveSpeech) => {
    if (state.settled || active !== state) return;
    try {
      const voices = synth.getVoices() ?? [];
      const voice = pickVoice(voices, state.locale);
      if (voice) {
        state.utterance.voice = voice;
        state.utterance.lang = voice.lang;
      }
    } catch {
      // Use the language tag already set on the utterance.
    }
    try {
      synth.speak(state.utterance);
    } catch {
      settle(state, false);
    }
  };

  return {
    available: true,
    speak(text, options) {
      try {
        // Drop the old sentence without firing its onEnd (a new one starts now).
        if (active) {
          active.settled = true;
          active = null;
        }
        clearTimers();
        if (synth.speaking || synth.pending) synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const state: ActiveSpeech = {
          utterance,
          locale: options.locale,
          options,
          started: false,
          settled: false,
        };
        utterance.lang = localeTag(options.locale);
        utterance.rate = clampSpeechRate(options.rate ?? DEFAULT_SPEECH_RATE);
        utterance.volume = clampVolume(options.volume ?? DEFAULT_VOLUME);
        utterance.onstart = () => {
          state.started = true;
          if (retryTimer !== null) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
        };
        utterance.onend = () => settle(state, true);
        utterance.onerror = () => settle(state, false);
        active = state;
        // Speak inside the tap or key press. iPhone and iPad only allow speech
        // that starts directly from a user action.
        speakNow(state);
        // Chrome on macOS can drop a speak() that follows cancel() at once.
        // If nothing started, retry once after a short gap.
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (state.settled || active !== state) return;
          if (state.started || synth.speaking || synth.pending) return;
          try {
            synth.cancel();
          } catch {
            // ignore
          }
          retryTimer = setTimeout(() => {
            retryTimer = null;
            speakNow(state);
          }, 80);
        }, 350);
        // If the engine never sends onend, release the UI after a safe time.
        const safeMs = Math.max(4000, text.length * 110 + 2500);
        safetyTimer = setTimeout(() => settle(state, true), safeMs);
      } catch {
        clearTimers();
        active = null;
        options.onError?.();
      }
    },
    stop() {
      if (active) {
        active.settled = true;
        active = null;
      }
      clearTimers();
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    },
  };
}

/** Shape of the expo-speech module, so mobile can pass it in without a hard dependency. */
export interface NativeSpeechModule {
  speak(
    text: string,
    options: {
      language: string;
      rate: number;
      volume: number;
      onDone?: () => void;
      onStopped?: () => void;
      onError?: () => void;
    },
  ): void;
  stop(): void;
}

/** expo-speech adapter for the mobile app. */
export function createNativeSpeaker(speech: NativeSpeechModule): Speaker {
  return {
    available: true,
    speak(text, options) {
      speech.stop();
      speech.speak(text, {
        language: localeTag(options.locale),
        rate: clampSpeechRate(options.rate ?? DEFAULT_SPEECH_RATE),
        volume: clampVolume(options.volume ?? DEFAULT_VOLUME),
        onDone: () => options.onEnd?.(),
        onStopped: () => options.onEnd?.(),
        onError: () => options.onError?.(),
      });
    },
    stop() {
      speech.stop();
    },
  };
}
