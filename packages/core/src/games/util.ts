import { loc } from '../types';
import type { ChoiceOption, ChoiceRound, Localized, Rng } from '../types';

export function option(label: string | Localized, emoji?: string): ChoiceOption {
  return { label: typeof label === 'string' ? loc(label, label) : label, ...(emoji ? { emoji } : {}) };
}

export function makeChoice(
  prompt: Localized,
  options: ChoiceOption[],
  correctIndex: number,
  extra?: { display?: string; revealMs?: number },
): ChoiceRound {
  return {
    kind: 'choice',
    prompt,
    options,
    correctIndex,
    ...(extra?.display !== undefined ? { display: extra.display } : {}),
    ...(extra?.revealMs !== undefined ? { revealMs: extra.revealMs } : {}),
  };
}

/** Put the correct item together with distractors in a random order. */
export function shuffleWithCorrect<T>(
  correct: T,
  distractors: readonly T[],
  rng: Rng,
): { options: T[]; correctIndex: number } {
  const options = rng.shuffle([correct, ...distractors]);
  return { options, correctIndex: options.indexOf(correct) };
}

export function uniqueNumbers(
  answer: number,
  count: number,
  rng: Rng,
  spread = 5,
  min = 0,
): number[] {
  const out = new Set<number>();
  let guard = 0;
  while (out.size < count && guard < 300) {
    guard += 1;
    const delta = rng.int(1, Math.max(1, spread)) * (rng.chance(0.5) ? 1 : -1);
    const value = answer + delta;
    if (value >= min && value !== answer) out.add(value);
  }
  let fallback = answer + spread + 1;
  while (out.size < count) {
    if (fallback >= min && fallback !== answer) out.add(fallback);
    fallback += 1;
  }
  return [...out];
}

/** Build a numeric multiple-choice round. */
export function numericChoice(
  prompt: Localized,
  answer: number,
  rng: Rng,
  spread = 5,
  min = 0,
): ChoiceRound {
  const distractors = uniqueNumbers(answer, 3, rng, spread, min);
  const { options, correctIndex } = shuffleWithCorrect(answer, distractors, rng);
  return makeChoice(
    prompt,
    options.map((n) => option(String(n))),
    correctIndex,
  );
}

export function cloneLocalized(label: Localized): Localized {
  return { en: label.en, hi: label.hi };
}
