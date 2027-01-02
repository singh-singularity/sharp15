import { describe, expect, it } from 'vitest';
import * as core from '../index';

const LEVELS = [1, 5, 10, 15, 20];
const SEEDS = [1, 2, 3, 4, 5];

function mirrorH(grid: string): string {
  const out = new Array<string>(9).fill('0');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (grid[r * 3 + c] === '1') out[r * 3 + (2 - c)] = '1';
  return out.join('');
}

function nonEmpty(text: { en: string; hi: string }): void {
  expect(text.en.trim().length).toBeGreaterThan(0);
  expect(text.hi.trim().length).toBeGreaterThan(0);
}

function validateRound(gameId: string, round: any): void {
  expect(round).toBeTruthy();
  switch (round.kind) {
    case 'choice': {
      expect(round.options.length).toBeGreaterThanOrEqual(2);
      nonEmpty(round.prompt);
      round.options.forEach((o: any) => nonEmpty(o.label));
      expect(round.correctIndex).toBeGreaterThanOrEqual(0);
      expect(round.correctIndex).toBeLessThan(round.options.length);
      break;
    }
    case 'target': {
      expect(typeof round.symbol).toBe('string');
      expect(round.symbol.length).toBeGreaterThan(0);
      expect(round.durationMs).toBeGreaterThanOrEqual(1600);
      break;
    }
    case 'multi-select': {
      expect(round.correctIds.length).toBe(round.list.length);
      for (const id of round.correctIds) expect(round.items.some((i: any) => i.id === id)).toBe(true);
      expect(round.items.length).toBeGreaterThan(round.correctIds.length);
      expect(round.distractionS).toBe(30);
      break;
    }
    case 'board': {
      expect(round.symbols.length).toBe(round.pairs * 2);
      const counts = new Map<string, number>();
      for (const s of round.symbols) counts.set(s, (counts.get(s) ?? 0) + 1);
      for (const n of counts.values()) expect(n).toBe(2);
      expect(round.pairs).toBeGreaterThanOrEqual(3);
      break;
    }
    case 'sequence': {
      expect(round.sequence.length).toBeGreaterThanOrEqual(3);
      expect(round.sequence.length).toBeLessThanOrEqual(8);
      for (const i of round.sequence) {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(round.tones.length);
      }
      break;
    }
    case 'order': {
      nonEmpty(round.prompt);
      expect([2, 3]).toContain(round.size);
      expect(round.cells).toHaveLength(round.size * round.size);
      const values = round.cells.filter((n: number) => n > 0).sort((a: number, b: number) => a - b);
      expect(values).toEqual(Array.from({ length: round.count }, (_, i) => i + 1));
      break;
    }
    case 'stroop': {
      const expected = round.ask === 'ink' ? round.ink : round.word;
      expect(round.options[round.correctIndex].key).toBe(expected);
      expect(new Set(round.options.map((o: any) => o.key)).size).toBe(round.options.length);
      nonEmpty(round.prompt);
      break;
    }
    case 'rule': {
      expect(['red', 'round', 'fruit', 'green']).toContain(round.rule.key);
      nonEmpty(round.rule.label);
      expect(round.item.emoji.length).toBeGreaterThan(0);
      expect(typeof round.shouldTap).toBe('boolean');
      break;
    }
    case 'grid': {
      expect(round.source).toHaveLength(9);
      expect(round.options).toHaveLength(4);
      expect(new Set(round.options).size).toBe(4);
      expect(round.options[round.correctIndex]).toBe(mirrorH(round.source));
      expect(mirrorH(round.source)).not.toBe(round.source);
      break;
    }
    case 'route': {
      expect(round.map).toHaveLength(6);
      expect(round.path.length).toBeGreaterThanOrEqual(3);
      expect(round.path.length).toBeLessThanOrEqual(6);
      expect(new Set(round.path).size).toBe(round.path.length);
      expect(round.askPosition).toBeGreaterThanOrEqual(0);
      expect(round.askPosition).toBeLessThan(round.path.length);
      const asked = round.map[round.path[round.askPosition]];
      expect(round.options[round.correctIndex].label).toEqual(asked.label);
      nonEmpty(round.prompt);
      break;
    }
    case 'voice': {
      expect(round.accepted.length).toBeGreaterThan(0);
      expect(round.fallbackOptions.length).toBe(3);
      expect(round.accepted).toContain(round.fallbackOptions[0]);
      break;
    }
    case 'chain': {
      expect(round.fallbackOptions[0].toUpperCase().startsWith(round.letter)).toBe(true);
      nonEmpty(round.prompt);
      break;
    }
    case 'fluency': {
      expect(round.durationS).toBe(60);
      expect(round.minItems).toBe(3);
      nonEmpty(round.category);
      break;
    }
    case 'tones': {
      const secondHigher = round.secondHz > round.firstHz;
      expect(round.correctIndex).toBe(secondHigher ? 1 : 0);
      expect(round.secondHz).not.toBe(round.firstHz);
      expect(round.gapSemitones).toBeGreaterThanOrEqual(1);
      break;
    }
    case 'sound-pattern': {
      expect(round.options).toHaveLength(3);
      expect(round.options[round.correctIndex]).toEqual(round.pattern);
      const keys = round.options.map((o: number[]) => o.join('-'));
      expect(new Set(keys).size).toBe(3);
      break;
    }
    case 'listen-answer': {
      expect(Number.isInteger(round.answer)).toBe(true);
      expect(round.answer).toBeGreaterThanOrEqual(0);
      expect(round.answer).toBeLessThanOrEqual(20);
      nonEmpty(round.spoken);
      nonEmpty(round.prompt);
      expect(round.spoken.en).not.toBe(round.spoken.hi);
      break;
    }
    case 'camera': {
      expect(['open', 'fist', 'pinch', 'point', 'peace']).toContain(round.pose);
      expect(typeof round.safety).toBe('boolean');
      nonEmpty(round.instruction);
      break;
    }
    case 'fingers': {
      expect(round.answer).toBeGreaterThanOrEqual(0);
      expect(round.answer).toBeLessThanOrEqual(10);
      nonEmpty(round.question);
      break;
    }
    case 'number': {
      expect(Number.isInteger(round.answer)).toBe(true);
      expect(round.answer).toBeGreaterThanOrEqual(0);
      nonEmpty(round.prompt);
      break;
    }
    case 'tiles': {
      expect(round.size).toBeGreaterThanOrEqual(3);
      expect(round.sequence.length).toBeGreaterThanOrEqual(3);
      expect(new Set(round.sequence).size).toBe(round.sequence.length);
      for (const cell of round.sequence) {
        expect(cell).toBeGreaterThanOrEqual(0);
        expect(cell).toBeLessThan(round.size * round.size);
      }
      nonEmpty(round.prompt);
      break;
    }
    case 'find': {
      expect(round.items.length).toBeGreaterThanOrEqual(4);
      expect(round.correctIndex).toBeGreaterThanOrEqual(0);
      expect(round.correctIndex).toBeLessThan(round.items.length);
      expect(new Set(round.items.map((i: any) => i.emoji)).size).toBe(round.items.length);
      nonEmpty(round.prompt);
      break;
    }
    case 'jumble': {
      expect(round.letters.length).toBe(round.word.length);
      expect(round.letters.slice().sort().join('')).toBe(round.word.split('').sort().join(''));
      expect(round.letters.join('')).not.toBe(round.word);
      nonEmpty(round.hint);
      break;
    }
    case 'switch': {
      expect(round.steps.length).toBeGreaterThanOrEqual(2);
      for (const step of round.steps) {
        expect(['open', 'fist', 'pinch', 'point', 'peace']).toContain(step.a);
        expect(['open', 'fist', 'pinch', 'point', 'peace']).toContain(step.b);
        expect(step.a).not.toBe(step.b);
      }
      nonEmpty(round.instruction);
      break;
    }
    case 'arm': {
      expect(round.reps).toBeGreaterThanOrEqual(1);
      nonEmpty(round.instruction);
      nonEmpty(round.prompt);
      break;
    }
    case 'trace': {
      expect(['circle', 'square', 'triangle', 'diamond']).toContain(round.shape);
      expect(round.points.length).toBeGreaterThanOrEqual(6);
      for (const p of round.points) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(1);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(1);
      }
      expect(round.tolerance).toBeGreaterThan(0);
      nonEmpty(round.shapeLabel);
      nonEmpty(round.prompt);
      break;
    }
    case 'thumb': {
      expect(round.targets).toEqual(['index', 'middle', 'ring', 'pinky']);
      expect(round.holdS).toBeGreaterThan(0);
      nonEmpty(round.instruction);
      nonEmpty(round.prompt);
      break;
    }
    case 'stand': {
      expect(round.reps).toBeGreaterThanOrEqual(2);
      nonEmpty(round.instruction);
      nonEmpty(round.prompt);
      break;
    }
    default:
      throw new Error(`${gameId}: unknown round kind ${String(round.kind)}`);
  }
}

describe('every game', () => {
  for (const game of core.ALL_GAMES) {
    it(`${game.id}: valid rounds at every level, and scoring works`, () => {
      for (const level of LEVELS) {
        for (const seed of SEEDS) {
          const rng = core.createRng(`${game.id}-${level}-${seed}`);
          const rounds = Array.from({ length: game.rounds }, (_, trial) => game.createRound(level, rng, trial));
          rounds.forEach((round) => validateRound(game.id, round));

          const good = rounds.map((_, i) => ({ type: 'trial', t: i * 1000, correct: true, reactionMs: 700 }));
          const allGood = game.score(good, { level });
          expect(allGood.accuracy).toBe(1);
          expect(allGood.level).toBe(level);
          expect(allGood.durationS).toBeGreaterThanOrEqual(0);

          const bad = rounds.map((_, i) => ({ type: 'trial', t: i * 1000, correct: false }));
          expect(game.score(bad, { level }).accuracy).toBe(0);
        }
      }
    });

    it(`${game.id}: same seed gives the same rounds (offline replay)`, () => {
      const a = core.createRng('same');
      const b = core.createRng('same');
      for (let trial = 0; trial < game.rounds; trial++) {
        expect(game.createRound(8, a, trial)).toEqual(game.createRound(8, b, trial));
      }
    });

    it(`${game.id}: asChoice, when present, returns a valid choice card`, () => {
      const rng = core.createRng('as-choice');
      for (const level of [1, 10, 20]) {
        for (let trial = 0; trial < game.rounds; trial++) {
          const round = game.createRound(level, rng, trial);
          if (!game.asChoice) continue;
          const card = game.asChoice(round);
          if (card === null) continue;
          expect(card.kind).toBe('choice');
          expect(card.options.length).toBeGreaterThanOrEqual(2);
          expect(card.correctIndex).toBeGreaterThanOrEqual(0);
          expect(card.correctIndex).toBeLessThan(card.options.length);
          card.options.forEach((o) => nonEmpty(o.label));
          nonEmpty(card.prompt);
        }
      }
    });
  }
});

describe('game-specific checks', () => {
  it('Spot the Match flash time shrinks with level but never drops below 700 ms', () => {
    expect(core.revealMsFor(1)).toBeGreaterThan(core.revealMsFor(10));
    expect(core.revealMsFor(20)).toBe(700);
    expect(core.revealMsFor(20)).toBeGreaterThanOrEqual(700);
  });

  it('Quick Tap is self-paced: no speed bonus and a “Not the marigold” choice', () => {
    expect(core.quickTap.fastMs).toBe(0);
    const round = core.quickTap.createRound(12, core.createRng(1), 1);
    expect(round.skipLabel.en).toContain('Not the marigold');
  });

  it('Shopping List grows from 4 to 9 items', () => {
    expect(core.shoppingCountFor(1)).toBe(4);
    expect(core.shoppingCountFor(20)).toBe(9);
  });

  it('Card Pairs grows from 3 to 7 pairs', () => {
    const rng = core.createRng(1);
    expect(core.cardPairs.createRound(1, rng, 0).pairs).toBe(3);
    expect(core.cardPairs.createRound(20, rng, 0).pairs).toBe(7);
  });

  it('Which Tone First gap shrinks with level and never goes below one semitone', () => {
    expect(core.toneGapFor(1)).toBe(12);
    expect(core.toneGapFor(20)).toBe(1);
    expect(core.toneGapFor(1)).toBeGreaterThan(core.toneGapFor(15));
  });

  it('Quick Tap tracks reaction time and false taps', () => {
    const events = [
      { type: 'trial', t: 0, correct: true, reactionMs: 500, extra: { isTarget: true } },
      { type: 'trial', t: 3000, correct: true, reactionMs: 0, extra: { isTarget: false } },
      { type: 'trial', t: 6000, correct: false, reactionMs: 0, extra: { isTarget: false, falseTap: true } },
      { type: 'trial', t: 9000, correct: false, extra: { isTarget: true } },
    ];
    const result = core.quickTap.score(events, { level: 6 });
    expect(result.accuracy).toBe(0.5);
    expect(result.reactionMs).toBe(500);
    expect(result.extra).toMatchObject({ falseTaps: 1, targets: 2, hits: 1 });
  });

  it('Colour Word reports interference cost', () => {
    const events = [
      { type: 'trial', t: 0, correct: true, reactionMs: 900, extra: { incongruent: false } },
      { type: 'trial', t: 2000, correct: true, reactionMs: 1100, extra: { incongruent: true } },
    ];
    expect(core.colourWord.score(events, { level: 8 }).extra).toMatchObject({ interferenceMs: 200 });
  });

  it('Bazaar Maths has no negative answers and level 10+ change is positive', () => {
    for (let seed = 0; seed < 100; seed++) {
      const rng = core.createRng(seed);
      for (const level of [2, 7, 12, 18]) {
        const round = core.bazaarMaths.createRound(level, rng, 0);
        expect(round.answer).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(round.answer)).toBe(true);
      }
    }
  });

  it('rangoli sequences avoid three of the same colour in a row', () => {
    const rng = core.createRng('rangoli');
    for (let i = 0; i < 200; i++) {
      const round = core.rangoliRepeat.createRound(20, rng, i % 3);
      for (let k = 2; k < round.sequence.length; k++) {
        const triple = [round.sequence[k - 2], round.sequence[k - 1], round.sequence[k]];
        expect(triple[0] === triple[1] && triple[1] === triple[2]).toBe(false);
      }
    }
  });

  it('what comes next displays the row with a question mark', () => {
    const round = core.whatComesNext.createRound(15, core.createRng(3), 0);
    expect(round.display).toContain('?');
  });
});
