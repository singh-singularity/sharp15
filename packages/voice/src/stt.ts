import { localeTag, type VoiceLocale } from './tts';

export interface RecognitionResult {
  transcript: string;
  isFinal: boolean;
  confidence: number;
}

export interface RecognizerStartOptions {
  locale: VoiceLocale;
  onResult: (result: RecognitionResult) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface Recognizer {
  readonly available: boolean;
  start(options: RecognizerStartOptions): void;
  stop(): void;
}

interface WebSpeechAlternative {
  transcript: string;
  confidence: number;
}

interface WebSpeechResult {
  isFinal: boolean;
  length: number;
  [index: number]: WebSpeechAlternative;
}

interface WebSpeechEvent {
  resultIndex: number;
  results: { length: number; [index: number]: WebSpeechResult };
}

interface WebSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: WebSpeechEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start(): void;
  stop(): void;
}

type WebSpeechCtor = new () => WebSpeechRecognition;

function getWebSpeechCtor(): WebSpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: WebSpeechCtor;
    webkitSpeechRecognition?: WebSpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * On-device/browser speech recognition via the Web Speech API.
 * No audio is stored: only the transcript text is passed to the caller.
 */
export function createWebRecognizer(): Recognizer {
  const Ctor = getWebSpeechCtor();
  if (!Ctor) {
    return {
      available: false,
      start: (options) => options.onError?.('unavailable'),
      stop: () => undefined,
    };
  }
  let recognition: WebSpeechRecognition | null = null;

  return {
    available: true,
    start(options) {
      try {
        recognition?.stop();
        const rec = new Ctor();
        recognition = rec;
        rec.lang = localeTag(options.locale);
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 3;
        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (!result) continue;
            const best = result[0];
            if (!best) continue;
            options.onResult({
              transcript: best.transcript,
              isFinal: result.isFinal,
              confidence: best.confidence ?? 0,
            });
          }
        };
        rec.onend = () => options.onEnd?.();
        rec.onerror = (event) => options.onError?.(event.error ?? 'error');
        rec.start();
      } catch {
        options.onError?.('error');
      }
    },
    stop() {
      try {
        recognition?.stop();
      } catch {
        // already stopped
      }
      recognition = null;
    },
  };
}

/** Minimal shape of expo-speech-recognition for the mobile adapter. */
export interface NativeRecognizerModule {
  start(options: { lang: string; interimResults: boolean; continuous: boolean }): void;
  stop(): void;
  addListener?: (event: string, listener: (payload: any) => void) => { remove?: () => void };
  requestPermissionsAsync?: () => Promise<{ granted: boolean }>;
}

/** Adapter for expo-speech-recognition on mobile. */
export function createNativeRecognizer(module: NativeRecognizerModule): Recognizer {
  return {
    available: true,
    start(options) {
      module.addListener?.('result', (payload: any) => {
        const transcript = payload?.results?.[0]?.transcript ?? payload?.transcript ?? '';
        if (transcript) {
          options.onResult({
            transcript,
            isFinal: Boolean(payload?.isFinal ?? payload?.results?.[0]?.isFinal ?? false),
            confidence: payload?.results?.[0]?.confidence ?? 0,
          });
        }
      });
      module.addListener?.('end', () => options.onEnd?.());
      module.addListener?.('error', (payload: any) => options.onError?.(String(payload?.message ?? 'error')));
      module.start({ lang: localeTag(options.locale), interimResults: true, continuous: false });
    },
    stop() {
      try {
        module.stop();
      } catch {
        // already stopped
      }
    },
  };
}
