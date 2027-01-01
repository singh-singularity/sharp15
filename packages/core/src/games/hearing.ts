import { clamp, scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { GameDefinition, Localized, Rng } from '../types';
import { makeChoice, option } from './util';
import type { ChoiceRound } from '../types';
import { generateListenQuestion } from '../hearing/words';

export interface ToneRound {
  kind: 'tones';
  firstHz: number;
  secondHz: number;
  gapSemitones: number;
  prompt: Localized;
  options: Localized[];
  correctIndex: number;
}

const BASE_TONES = [392, 440, 494, 523, 587];

/** Gap shrinks as level rises: 12 semitones at level 1 → 1 semitone at level 20. */
export function toneGapFor(level: number): number {
  return clamp(12 - Math.floor(level * 0.6), 1, 12);
}

export const whichToneFirst: GameDefinition<ToneRound> = {
  id: 'which-tone-first',
  domain: 'hearing',
  inputs: ['audio', 'touch'],
  levels: [1, 20],
  rounds: 8,
  title: loc('Which Tone First', 'कौन-सी आवाज़ ऊँची'),
  instructions: loc(
    'Two sounds play, one after the other. Tell me which sound was higher. Use headphones if you have them.',
    'दो आवाज़ें एक के बाद एक बजती हैं। बताइए कौन-सी आवाज़ ज़्यादा ऊँची थी। हेडफ़ोन हो तो लगाइए।',
  ),
  createRound(level, rng) {
    const gap = toneGapFor(level);
    const base = rng.pick(BASE_TONES);
    let direction = rng.chance(0.5) ? 1 : -1;
    let second = base * Math.pow(2, (direction * gap) / 12);
    if (second < 200 || second > 1400) {
      direction = -direction;
      second = base * Math.pow(2, (direction * gap) / 12);
    }
    const options = [loc('The first sound', 'पहली आवाज़'), loc('The second sound', 'दूसरी आवाज़')];
    return {
      kind: 'tones',
      firstHz: base,
      secondHz: Math.round(second),
      gapSemitones: gap,
      prompt: loc('Which sound was higher?', 'कौन-सी आवाज़ ज़्यादा ऊँची थी?'),
      options,
      correctIndex: direction > 0 ? 1 : 0,
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

const SCALE = [392, 440, 494, 523, 587, 659, 784];

export interface SoundPatternRound {
  kind: 'sound-pattern';
  scale: number[];
  pattern: number[];
  options: number[][];
  correctIndex: number;
  prompt: Localized;
  playLabel: Localized;
  promptInstruction: Localized;
}

function randomPattern(length: number, rng: Rng): number[] {
  let index = rng.int(1, SCALE.length - 2);
  const out = [index];
  for (let i = 1; i < length; i++) {
    index = clamp(index + rng.pick([-2, -1, 1, 2]), 0, SCALE.length - 1);
    out.push(index);
  }
  return out;
}

function samePattern(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export const soundMatch: GameDefinition<SoundPatternRound> = {
  id: 'sound-match',
  domain: 'hearing',
  inputs: ['audio', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Sound Match', 'आवाज़ मिलाइए'),
  instructions: loc(
    'You hear a short tune. Then three tunes are offered. Play each one and choose the tune you heard first. Use headphones if you have them.',
    'एक छोटी धुन सुनाई देगी। फिर तीन धुनें दी जाएँगी। हर एक बजाइए और वही धुन चुनिए जो पहले सुनाई दी थी। हेडफ़ोन हो तो लगाइए।',
  ),
  createRound(level, rng) {
    const length = 2 + Math.floor(level / 8);
    const pattern = randomPattern(length, rng);
    const options = [pattern];
    let guard = 0;
    while (options.length < 3 && guard < 200) {
      guard += 1;
      const candidate = randomPattern(length, rng);
      if (!options.some((o) => samePattern(o, candidate))) options.push(candidate);
    }
    while (options.length < 3) {
      const fallback = pattern.map((v, i) => (v + options.length + i + 1) % SCALE.length);
      if (!options.some((o) => samePattern(o, fallback))) options.push(fallback);
      else options.push(pattern.map((v) => (v + options.length) % SCALE.length));
    }
    const shuffled = rng.shuffle(options);
    return {
      kind: 'sound-pattern',
      scale: SCALE,
      pattern,
      options: shuffled,
      correctIndex: shuffled.findIndex((o) => samePattern(o, pattern)),
      prompt: loc('Which tune did you hear first?', 'पहले कौन-सी धुन सुनाई दी थी?'),
      playLabel: loc('Play', 'बजाइए'),
      promptInstruction: loc('Listen to this tune.', 'यह धुन सुनिए।'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface ListenAnswerRound {
  kind: 'listen-answer';
  /** The question to speak. It stays audio-only so the player really listens. */
  spoken: Localized;
  answer: number;
  prompt: Localized;
  playLabel: Localized;
}

/**
 * A short spoken number question (for example “five and three, what is the
 * sum?”). The player listens and types the answer. Nothing is shown from the
 * question text, so this is a listening game, not a reading game.
 */
export const listenAnswer: GameDefinition<ListenAnswerRound> = {
  id: 'listen-answer',
  domain: 'hearing',
  inputs: ['audio', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Listen and Answer', 'सुनिए और जवाब दीजिए'),
  instructions: loc(
    'A short question is spoken. Listen well and type the answer. You can play the question again.',
    'एक छोटा सवाल बोला जाएगा। ध्यान से सुनिए और जवाब टाइप कीजिए। आप सवाल फिर बजा सकते हैं।',
  ),
  createRound(level, rng) {
    const q = generateListenQuestion(rng, level);
    return {
      kind: 'listen-answer',
      spoken: q.spoken,
      answer: q.answer,
      prompt: loc('Listen. Then type the answer.', 'सुनिए। फिर जवाब टाइप कीजिए।'),
      playLabel: loc('Play the question', 'सवाल बजाइए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export function makeToneChoice(round: ToneRound): ChoiceRound {
  return makeChoice(
    round.prompt,
    round.options.map((o) => option(o)),
    round.correctIndex,
  );
}
