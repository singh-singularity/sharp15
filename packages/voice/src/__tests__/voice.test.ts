import { describe, expect, it } from 'vitest';
import {
  clampSpeechRate,
  createNativeRecognizer,
  createNativeSpeaker,
  createWebRecognizer,
  createWebSpeaker,
  DEFAULT_SPEECH_RATE,
  initialLetter,
  levenshtein,
  matchAnswer,
  normalizeText,
  similarity,
  startsWithLetter,
  toDigits,
  uniqueWords,
  localeTag,
  pickVoice,
} from '../index';

describe('normalisation', () => {
  it('lowercases, strips punctuation and collapses spaces', () => {
    expect(normalizeText('  Glass, please!  ')).toBe('glass please');
    expect(normalizeText('मेरा नाम मीना है।')).toBe('मेरा नाम मीना है');
  });

  it('converts Devanagari digits', () => {
    expect(toDigits('१२३')).toBe('123');
  });

  it('converts English and Hindi number words to digits', () => {
    expect(toDigits('seven')).toBe('7');
    expect(toDigits('I said seven')).toBe('I said 7');
    expect(toDigits('सात')).toBe('7');
    expect(toDigits('दस')).toBe('10');
    expect(toDigits('twelve')).toBe('12');
  });

  it('levenshtein and similarity behave as expected', () => {
    expect(levenshtein('glass', 'glass')).toBe(0);
    expect(levenshtein('glass', 'glsas')).toBe(2);
    expect(similarity('abcd', 'abcd')).toBe(1);
    expect(similarity('abcd', 'abce')).toBeCloseTo(0.75, 5);
  });
});

describe('forgiving answer matcher', () => {
  const glass = ['glass', 'cup', 'tumbler', 'गिलास', 'कप'];
  const elephant = ['elephant', 'हाथी'];
  const moon = ['moon', 'चाँद', 'चांद'];
  const key = ['key', 'चाबी'];

  it('matches an exact English synonym', () => {
    expect(matchAnswer('Cup', glass)).toMatchObject({ matched: true, best: 'cup', score: 1 });
    expect(matchAnswer('tumbler', glass).matched).toBe(true);
  });

  it('matches Hindi words and mixed script', () => {
    expect(matchAnswer('गिलास', glass).matched).toBe(true);
    expect(matchAnswer('हाथी', elephant).matched).toBe(true);
    expect(matchAnswer('चांद', moon).matched).toBe(true); // alternate spelling accepted
  });

  it('tolerates small speech-recognition errors', () => {
    expect(matchAnswer('elephnt', elephant).matched).toBe(true);
    expect(matchAnswer('chabi', key)).toMatchObject({ matched: true });
    expect(matchAnswer('umbrella please', ['umbrella']).matched).toBe(true);
    expect(matchAnswer('it is a cup', glass).matched).toBe(true);
  });

  it('rejects a different word', () => {
    expect(matchAnswer('spoon', glass).matched).toBe(false);
    expect(matchAnswer('chair', key).matched).toBe(false);
    expect(matchAnswer('', glass).matched).toBe(false);
  });

  it('matches numbers spoken as words or digits, in both languages', () => {
    expect(matchAnswer('seven', ['7'])).toMatchObject({ matched: true, normalized: '7' });
    expect(matchAnswer('7', ['seven'])).toMatchObject({ matched: true, normalized: '7' });
    expect(matchAnswer('सात', ['7']).matched).toBe(true);
    expect(matchAnswer('१४', ['14']).matched).toBe(true);
    expect(matchAnswer('fourteen', ['14']).matched).toBe(true);
    expect(matchAnswer('four', ['14']).matched).toBe(false);
    expect(matchAnswer('7', ['8']).matched).toBe(false);
  });

  it('scores a near miss below an exact hit', () => {
    expect(matchAnswer('elephnt', elephant).score).toBeLessThan(1);
    expect(matchAnswer('elephant', elephant).score).toBe(1);
  });
});

describe('word-chain first letters', () => {
  it('accepts words that start with the letter, in Latin or Devanagari', () => {
    expect(startsWithLetter('Elephant', 'E')).toBe(true);
    expect(startsWithLetter('elephant', 'e')).toBe(true);
    expect(startsWithLetter('एलिफेंट', 'E')).toBe(true);
    expect(startsWithLetter('हाथी', 'H')).toBe(true);
    expect(startsWithLetter('Tiger', 'E')).toBe(false);
    expect(initialLetter('घर')).toBe('G');
  });
});

describe('category fluency', () => {
  it('counts unique real words and ignores fillers', () => {
    const words = uniqueWords(['dog, cat, dog', 'cow and the cat', 'um', 'मतलब', 'मछली']);
    expect(words).toHaveLength(4); // dog, cat, cow, मछली
    expect(uniqueWords([])).toHaveLength(0);
  });
});

describe('text to speech adapters', () => {
  it('uses a 0.85× default rate and clamps user settings', () => {
    expect(DEFAULT_SPEECH_RATE).toBe(0.85);
    expect(clampSpeechRate(0.1)).toBe(0.6);
    expect(clampSpeechRate(3)).toBe(1.3);
    expect(localeTag('hi')).toBe('hi-IN');
    expect(localeTag('en')).toBe('en-IN');
  });

  it('picks the friendly voice first and skips novelty voices', () => {
    const voices = [
      { name: 'Fred', lang: 'en-US' },
      { name: 'Rishi', lang: 'en-IN' },
      { name: 'Tara', lang: 'en-IN' },
      { name: 'Lekha', lang: 'hi-IN' },
    ];
    expect(pickVoice(voices, 'en')?.name).toBe('Tara');
    expect(pickVoice(voices, 'hi')?.name).toBe('Lekha');
    expect(pickVoice([{ name: 'Fred', lang: 'en-US' }, { name: 'Karen', lang: 'en-AU' }], 'en')?.name).toBe('Karen');
    expect(pickVoice([{ name: 'Fred', lang: 'en-US' }], 'en')).toBeUndefined();
    expect(pickVoice([{ name: 'Samantha', lang: 'en-US' }], 'hi')).toBeUndefined();
  });

  it('native adapter passes language, rate, volume and fires onDone', () => {
    const calls: any[] = [];
    const speaker = createNativeSpeaker({
      speak(text, options) {
        calls.push({ text, options });
        options.onDone?.();
      },
      stop() {},
    });
    const ended = { value: false };
    speaker.speak('नमस्ते', { locale: 'hi', rate: 0.9, volume: 0.7, onEnd: () => (ended.value = true) });
    expect(calls).toHaveLength(1);
    expect(calls[0].text).toBe('नमस्ते');
    expect(calls[0].options).toMatchObject({ language: 'hi-IN', rate: 0.9, volume: 0.7 });
    expect(ended.value).toBe(true);
    expect(speaker.available).toBe(true);
  });

  it('web adapters report unavailable outside a browser and fail softly', () => {
    const speaker = createWebSpeaker();
    expect(speaker.available).toBe(false);
    let failed = false;
    speaker.speak('hi', { locale: 'en', onError: () => (failed = true) });
    expect(failed).toBe(true);
    speaker.stop();

    const recognizer = createWebRecognizer();
    expect(recognizer.available).toBe(false);
    let error = '';
    recognizer.start({ locale: 'en', onResult: () => undefined, onError: (m) => (error = m) });
    expect(error).toBe('unavailable');
    recognizer.stop();
  });
});

describe('speech to text adapter (mobile)', () => {
  it('wires result, end and error listeners', () => {
    const listeners = new Map<string, (payload: any) => void>();
    let started: any = null;
    const recognizer = createNativeRecognizer({
      start(options) {
        started = options;
      },
      stop() {},
      addListener(event, listener) {
        listeners.set(event, listener);
        return { remove: () => undefined };
      },
    });
    const results: string[] = [];
    let ended = false;
    recognizer.start({
      locale: 'en',
      onResult: (r) => results.push(`${r.transcript}:${r.isFinal}`),
      onEnd: () => (ended = true),
    });
    expect(started).toMatchObject({ lang: 'en-IN', interimResults: true });
    listeners.get('result')?.({ results: [{ transcript: 'apple', isFinal: true, confidence: 0.9 }], isFinal: true });
    listeners.get('end')?.({});
    expect(results).toEqual(['apple:true']);
    expect(ended).toBe(true);
  });
});
