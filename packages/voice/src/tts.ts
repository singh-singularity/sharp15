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
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queued: SpeechSynthesisUtterance | null = null;
  let queuedLocale: VoiceLocale = 'en';
  let waitingVoices = false;

  const clearQueued = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (queued) synth.removeEventListener?.('voiceschanged', flush);
    queued = null;
    waitingVoices = false;
  };

  function flush() {
    const utterance = queued;
    if (!utterance) return;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const voices = synth.getVoices();
    const voice = pickVoice(voices, queuedLocale);
    if (!voice && voices.length === 0 && waitingVoices) {
      // Voices often load a moment after the page opens. Speak as soon as they arrive.
      waitingVoices = false;
      timer = setTimeout(flush, 2000);
      return;
    }
    synth.removeEventListener?.('voiceschanged', flush);
    queued = null;
    waitingVoices = false;
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    try {
      synth.speak(utterance);
    } catch {
      // The engine will call onerror when a sentence cannot be spoken.
    }
  }

  return {
    available: true,
    speak(text, options) {
      try {
        clearQueued();
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const tag = localeTag(options.locale);
        utterance.lang = tag;
        utterance.rate = clampSpeechRate(options.rate ?? DEFAULT_SPEECH_RATE);
        utterance.volume = clampVolume(options.volume ?? DEFAULT_VOLUME);
        utterance.onend = () => options.onEnd?.();
        utterance.onerror = () => options.onError?.();
        queued = utterance;
        queuedLocale = options.locale;
        waitingVoices = true;
        synth.addEventListener?.('voiceschanged', flush);
        // Small gap after cancel() so Chrome does not drop the new sentence.
        timer = setTimeout(flush, 70);
      } catch {
        clearQueued();
        options.onError?.();
      }
    },
    stop() {
      clearQueued();
      synth.cancel();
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
