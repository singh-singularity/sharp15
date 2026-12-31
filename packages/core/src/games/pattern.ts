import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { ChoiceRound, GameDefinition, Localized, Rng } from '../types';
import { numericChoice } from './util';

type Mode = 'add' | 'alt' | 'cycle' | 'mult' | 'sub' | 'square' | 'altAdd' | 'fib' | 'twoStep';

function nextSequence(level: number, rng: Rng): { shown: number[]; answer: number } {
  let mode: Mode;
  if (level <= 3) mode = 'add';
  else if (level <= 6) mode = rng.pick(['add', 'alt', 'sub'] as const);
  else if (level <= 10) mode = rng.pick(['add', 'alt', 'cycle', 'sub', 'mult'] as const);
  else if (level <= 14) mode = rng.pick(['cycle', 'mult', 'sub', 'square', 'altAdd'] as const);
  else if (level <= 17) mode = rng.pick(['square', 'fib', 'twoStep', 'mult'] as const);
  else mode = rng.pick(['square', 'fib', 'twoStep', 'altAdd'] as const);

  switch (mode) {
    case 'add': {
      const step = rng.int(2, level <= 3 ? 5 : 9);
      const start = rng.int(1, 12);
      return { shown: [0, 1, 2, 3].map((i) => start + i * step), answer: start + 4 * step };
    }
    case 'alt': {
      const a = rng.int(2, 12);
      const b = a + rng.int(1, 4);
      return { shown: [a, b, a, b], answer: a };
    }
    case 'cycle': {
      const a = rng.int(1, 8);
      const b = a + rng.int(1, 3);
      const c = b + rng.int(1, 3);
      return { shown: [a, b, c, a], answer: b };
    }
    case 'sub': {
      const step = rng.int(3, 8);
      const start = 25 + rng.int(0, 25);
      return { shown: [0, 1, 2, 3].map((i) => start - i * step), answer: start - 4 * step };
    }
    case 'mult': {
      const factor = rng.pick([2, 2, 3] as const);
      const base = rng.int(1, factor === 3 ? 3 : 5);
      return {
        shown: [0, 1, 2, 3].map((i) => base * Math.pow(factor, i)),
        answer: base * Math.pow(factor, 4),
      };
    }
    case 'square': {
      const start = rng.int(level <= 14 ? 1 : 2, level <= 14 ? 5 : 7);
      return {
        shown: [0, 1, 2, 3].map((i) => (start + i) * (start + i)),
        answer: (start + 4) * (start + 4),
      };
    }
    case 'altAdd': {
      const first = rng.int(2, 9);
      const second = rng.int(2, 9);
      const shown = [rng.int(1, 9)];
      for (let i = 1; i < 5; i++) {
        shown.push((shown[i - 1] as number) + (i % 2 === 1 ? first : second));
      }
      return { shown: shown.slice(0, 4), answer: shown[4] as number };
    }
    case 'fib': {
      const a = rng.int(1, 5);
      const b = rng.int(2, 6);
      const shown = [a, b, a + b, a + 2 * b];
      return { shown, answer: (shown[2] as number) + (shown[3] as number) };
    }
    case 'twoStep': {
      // Rule: double the number, then add one.
      const start = rng.int(2, 6);
      const shown = [start];
      for (let i = 1; i < 5; i++) shown.push((shown[i - 1] as number) * 2 + 1);
      return { shown: shown.slice(0, 4), answer: shown[4] as number };
    }
  }
}

export const whatComesNext: GameDefinition<ChoiceRound> = {
  id: 'what-comes-next',
  domain: 'pattern',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 8,
  fastMs: 6000,
  title: loc('What Comes Next', 'अगला क्या आएगा'),
  instructions: loc(
    'Look at the row of numbers. Find the rule. Choose the number that comes next.',
    'संख्याओं की पंक्ति देखिए। नियम पहचानिए। अगली संख्या चुनिए।',
  ),
  createRound(level, rng) {
    const { shown, answer } = nextSequence(level, rng);
    const base = numericChoice(
      loc('What number comes next?', 'अगली संख्या कौन-सी है?'),
      answer,
      rng,
      Math.max(2, Math.round(answer * 0.25)),
      0,
    );
    return { ...base, display: `${shown.join('   ')}   ?`, options: base.options };
  },
  asChoice: (round) => round,
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export function formatSequenceDisplay(shown: readonly number[]): string {
  return [...shown, '?'].join('   ');
}

export interface RangoliTone {
  id: string;
  color: string;
  freq: number;
}

export interface SequenceRound {
  kind: 'sequence';
  tones: RangoliTone[];
  sequence: number[];
  playMs: number;
  gapMs: number;
  prompt: Localized;
  doneLabel: Localized;
}

export const RANGOLI_TONES: RangoliTone[] = [
  { id: 'marigold', color: '#D97706', freq: 392 },
  { id: 'teal', color: '#0E7490', freq: 440 },
  { id: 'leaf', color: '#4D7C0F', freq: 494 },
  { id: 'rose', color: '#BE185D', freq: 523 },
  { id: 'indigo', color: '#4338CA', freq: 587 },
];

export function rangoliLength(level: number): number {
  return Math.min(8, 3 + Math.floor((level - 1) / 3));
}

export const rangoliRepeat: GameDefinition<SequenceRound> = {
  id: 'rangoli-repeat',
  domain: 'pattern',
  inputs: ['touch', 'audio'],
  levels: [1, 20],
  rounds: 3,
  title: loc('Rangoli Repeat', 'रंगोली दोहराइए'),
  instructions: loc(
    'Colours light up one by one, with a sound. Watch and listen. Then tap the same colours in the same order.',
    'एक-एक कर रंग जलते हैं, आवाज़ के साथ। देखिए और सुनिए। फिर वही रंग उसी क्रम में दबाइए।',
  ),
  createRound(level, rng) {
    const length = rangoliLength(level);
    const sequence: number[] = [];
    for (let i = 0; i < length; i++) {
      let choice = rng.int(0, RANGOLI_TONES.length - 1);
      let guard = 0;
      while (i >= 2 && sequence[i - 1] === choice && sequence[i - 2] === choice && guard < 20) {
        choice = rng.int(0, RANGOLI_TONES.length - 1);
        guard += 1;
      }
      sequence.push(choice);
    }
    return {
      kind: 'sequence',
      tones: RANGOLI_TONES,
      sequence,
      playMs: Math.max(380, 700 - level * 12),
      gapMs: 160,
      prompt: loc('Watch and listen. Then tap the same order.', 'देखिए और सुनिए। फिर वही क्रम दबाइए।'),
      doneLabel: loc('Done', 'पूरा हुआ'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};
