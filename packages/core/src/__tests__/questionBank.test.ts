import { describe, expect, it } from 'vitest';
import {
  BANK_LEVELS,
  BANK_TYPES,
  BANK_VARIANTS,
  QUESTION_BANK_SIZE,
  bankQuestion,
  bankQuestionId,
  buildQuestionBank,
  exampleForBankType,
  exampleMatchesActual,
  createRng,
  levelCheck,
  makeTrialEvent,
} from '../index';

describe('the 1,00,000-question bank', () => {
  it('holds 10 types × 10 levels × 1,000 variants = 1,00,000 ready questions', () => {
    expect(BANK_TYPES).toHaveLength(10);
    expect(BANK_LEVELS).toBe(10);
    expect(BANK_VARIANTS).toBe(1000);
    expect(QUESTION_BANK_SIZE).toBe(100_000);
    const bank = buildQuestionBank();
    expect(bank).toHaveLength(100_000);
    expect(new Set(bank.map((q) => q.id)).size).toBe(100_000);
  }, 60_000);

  it('every question is a valid four-choice card in both languages', { timeout: 60_000 }, () => {
    for (const question of buildQuestionBank()) {
      expect(question.kind).toBe('choice');
      expect(question.prompt.en.trim().length).toBeGreaterThan(0);
      expect(question.prompt.hi.trim().length).toBeGreaterThan(0);
      expect(question.options).toHaveLength(4);
      expect(question.correctIndex).toBeGreaterThanOrEqual(0);
      expect(question.correctIndex).toBeLessThan(4);
      const labels = question.options.map((o) => o.label.en);
      expect(new Set(labels).size).toBe(4);
      for (const option of question.options) {
        expect(option.label.en.trim().length).toBeGreaterThan(0);
        expect(option.label.hi.trim().length).toBeGreaterThan(0);
      }
      expect(question.domain).toBe(BANK_TYPES.find((t) => t.id === question.typeId)!.domain);
      expect(question.level).toBeGreaterThanOrEqual(1);
      expect(question.level).toBeLessThanOrEqual(10);
    }
  });

  it('same id always gives the same question', () => {
    expect(bankQuestion('quick-maths', 7, 33)).toEqual(bankQuestion('quick-maths', 7, 33));
    expect(bankQuestionId('opposites', 3, 5)).toBe('opposites-3-5');
    const a = bankQuestion('number-series', 5, 1);
    const b = bankQuestion('number-series', 9, 1);
    expect(a).not.toEqual(b);
  });

  it('covers all nine skill areas, including listening', () => {
    const domains = new Set(BANK_TYPES.map((t) => t.domain));
    for (const domain of ['memory', 'speed', 'logic', 'pattern', 'language', 'attention', 'spatial', 'hearing']) {
      expect(domains.has(domain as never)).toBe(true);
    }
  });

  it('gives a worked example for every type that never matches the actual question', () => {
    for (const type of BANK_TYPES) {
      for (const level of [1, 5, 10]) {
        for (const variant of [0, 7, 33, 89, 250, 501, 999]) {
          const actual = bankQuestion(type.id, level, variant);
          const example = exampleForBankType(type.id, actual);
          expect(example).not.toBeNull();
          expect(example!.prompt.en.trim().length).toBeGreaterThan(0);
          expect(example!.prompt.hi.trim().length).toBeGreaterThan(0);
          expect(example!.answer.en.trim().length).toBeGreaterThan(0);
          expect(example!.answer.hi.trim().length).toBeGreaterThan(0);
          expect(example!.steps.length).toBeGreaterThanOrEqual(2);
          for (const step of example!.steps) {
            expect(step.en.trim().length).toBeGreaterThan(0);
            expect(step.hi.trim().length).toBeGreaterThan(0);
          }
          expect(exampleMatchesActual(example!, actual)).toBe(false);
        }
      }
    }
  });

  it('has single right answers for many seeds', () => {
    for (let v = 0; v < 100; v += 7) {
      for (const type of BANK_TYPES) {
        for (const level of [1, 5, 10]) {
          const q = bankQuestion(type.id, level, v);
          expect(q.options[q.correctIndex]).toBeTruthy();
          expect(q.options.filter((o) => o.label.en === q.options[q.correctIndex]!.label.en)).toHaveLength(1);
        }
      }
    }
  });
});

describe('the adaptive first test (level check)', () => {
  function playWith(answers: Record<string, { correct: boolean; ms: number }>, targetType: string) {
    const rng = createRng('first-test');
    const levels: number[] = [];
    for (let trial = 0; trial < levelCheck.rounds; trial++) {
      const round = levelCheck.createRound(10, rng, trial);
      if (round.mix.gameId === targetType) levels.push(round.bank.level);
      if (round.kind === 'choice') {
        const answer = answers[round.mix.gameId];
        levelCheck.onAnswer?.(trial, answer?.correct ?? false, answer?.ms);
      }
    }
    return levels;
  }

  it('asks 104 rounds: 100 bank questions plus 4 hand camera rounds', () => {
    expect(levelCheck.rounds).toBe(104);
    const rng = createRng('count');
    const kinds: string[] = [];
    for (let trial = 0; trial < levelCheck.rounds; trial++) {
      kinds.push(levelCheck.createRound(10, rng, trial).kind);
    }
    expect(kinds.filter((k) => k === 'choice')).toHaveLength(100);
    expect(kinds.filter((k) => k !== 'choice')).toHaveLength(4);
  });

  it('a quick right answer jumps three levels for that question type only', () => {
    // number-recall fastMs is 5000 ms. First answer at level 5, then quick right.
    const levels = playWith({ 'number-recall': { correct: true, ms: 1200 } }, 'number-recall');
    expect(levels).toEqual([5, 8, 10, 10, 10, 10, 10, 10, 10, 10]);
  });

  it('quick maths starts at 5 and drops one level for every miss', () => {
    const levels = playWith({ 'quick-maths': { correct: false, ms: 3000 } }, 'quick-maths');
    expect(levels).toEqual([5, 4, 3, 2, 1, 1, 1, 1, 1, 1]);
  });

  it('a slower right answer raises the level by one', () => {
    // Quick maths fastMs is 5000 ms; 12000 ms counts as slow.
    const levels = playWith({ 'quick-maths': { correct: true, ms: 12000 } }, 'quick-maths');
    expect(levels).toEqual([5, 6, 7, 8, 9, 10, 10, 10, 10, 10]);
  });

  it('a fast type climbs while a weak type falls, with no cross-talk', () => {
    const quick = playWith(
      {
        'number-recall': { correct: true, ms: 1000 },
        'number-series': { correct: false, ms: 2000 },
      },
      'number-recall',
    );
    const weak = playWith(
      {
        'number-recall': { correct: true, ms: 1000 },
        'number-series': { correct: false, ms: 2000 },
      },
      'number-series',
    );
    expect(quick).toEqual([5, 8, 10, 10, 10, 10, 10, 10, 10, 10]);
    expect(weak).toEqual([5, 4, 3, 2, 1, 1, 1, 1, 1, 1]);
  });

  it('stores one result per skill area at the level measured for its question types', () => {
    // Start a fresh first test, then drop quick maths one level (trial index 2).
    const rng = createRng('score-test');
    levelCheck.createRound(10, rng, 0);
    levelCheck.onAnswer?.(2, false, 3000);
    const events = [
      makeTrialEvent(true, 1000, 800, { mixDomain: 'memory', mixGame: 'number-recall' }),
      makeTrialEvent(false, 2000, 3000, { mixDomain: 'memory', mixGame: 'number-recall' }),
      makeTrialEvent(true, 3000, 900, { mixDomain: 'logic', mixGame: 'quick-maths' }),
    ];
    const scored = levelCheck.score(events, { level: 1, levels: { memory: 9, logic: 12 } });
    const byDomain = scored.extra!.byDomain as Record<
      string,
      {
        accuracy: number;
        trials: number;
        level: number;
        tests: Record<string, { trials: number; level: number }>;
      }
    >;
    // Number Recall kept level 5 of 10 -> 10 of 20. Quick Maths fell to 4 -> 8.
    expect(byDomain.memory).toMatchObject({ accuracy: 0.5, trials: 2, level: 10 });
    expect(byDomain.memory!.tests['number-recall']!.level).toBe(10);
    expect(byDomain.logic).toMatchObject({ accuracy: 1, trials: 1, level: 8 });
    expect(byDomain.logic!.tests['quick-maths']).toMatchObject({ trials: 1, level: 8 });
    expect(scored.extra!.typeLevels).toMatchObject({ 'number-recall': 5, 'quick-maths': 4 });
  });
});
