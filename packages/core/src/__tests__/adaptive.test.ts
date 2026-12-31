import { describe, expect, it } from 'vitest';
import { AdaptiveLadder, DEFAULT_ADAPTIVE, SkillLadders, nextLevel } from '../adaptive';
import { createRng } from '../rng';
import {
  buildFindRound,
  dailyMix,
  handSwitch,
  levelCheck,
  lightTiles,
  makeTrialEvent,
  mentalMaths,
  tilesFor,
  jumbleLengthFor,
  wordJumble,
} from '../index';

describe('adaptive level ladder (3-up / 2-down, faster when quick)', () => {
  it('keeps the level after one or two correct answers', () => {
    let state = nextLevel({ level: 5, streak: 0, misses: 0 }, true);
    expect(state).toEqual({ level: 5, streak: 1, misses: 0 });
    state = nextLevel(state, true);
    expect(state).toEqual({ level: 5, streak: 2, misses: 0 });
  });

  it('goes up one level after three correct answers in a row', () => {
    let state = { level: 5, streak: 0, misses: 0 };
    state = nextLevel(state, true);
    state = nextLevel(state, true);
    state = nextLevel(state, true);
    expect(state.level).toBe(6);
    expect(state.streak).toBe(0);
  });

  it('two quick correct answers in a row go up a level', () => {
    let state = nextLevel({ level: 5, streak: 0, misses: 0 }, true, undefined, { fast: true });
    expect(state).toEqual({ level: 5, streak: 2, misses: 0 });
    state = nextLevel(state, true, undefined, { fast: true });
    expect(state.level).toBe(6);
    expect(state.streak).toBe(0);
  });

  it('a quick miss still counts as one miss only', () => {
    const state = nextLevel({ level: 5, streak: 0, misses: 0 }, false, undefined, { fast: true });
    expect(state.level).toBe(5);
    expect(state.misses).toBe(1);
  });

  it('goes down one level after two misses in a row', () => {
    let state = { level: 5, streak: 2, misses: 0 };
    state = nextLevel(state, false);
    expect(state).toEqual({ level: 5, streak: 0, misses: 1 });
    state = nextLevel(state, false);
    expect(state).toEqual({ level: 4, streak: 0, misses: 0 });
  });

  it('a correct answer clears the miss count', () => {
    let state = { level: 5, streak: 0, misses: 1 };
    state = nextLevel(state, true);
    expect(state.misses).toBe(0);
    expect(state.level).toBe(5);
  });

  it('never goes below 1 or above 20', () => {
    let low = { level: 1, streak: 0, misses: 1 };
    low = nextLevel(low, false);
    expect(low.level).toBe(1);
    let high = { level: 20, streak: 2, misses: 0 };
    high = nextLevel(high, true);
    expect(high.level).toBe(20);
  });

  it('climbs when the player answers 80% correctly', () => {
    const ladder = new AdaptiveLadder(5);
    for (let i = 0; i < 400; i++) ladder.record(i % 5 !== 4);
    expect(ladder.level).toBeGreaterThan(10);
    expect(ladder.level).toBeLessThanOrEqual(20);
  });

  it('stays lower when the player answers only 50% correctly', () => {
    const ladder = new AdaptiveLadder(10);
    for (let i = 0; i < 200; i++) ladder.record(i % 2 === 0);
    // Alternating right and wrong never makes a streak in either direction.
    expect(ladder.level).toBeLessThanOrEqual(10);
  });

  it('uses upStep and downStep when a game needs a faster climb', () => {
    const options = { upStreak: 1, downStreak: 1, fastBonus: 1, upStep: 2, downStep: 1 };
    let state = { level: 7, streak: 0, misses: 0 };
    state = nextLevel(state, true, { ...DEFAULT_ADAPTIVE, ...options });
    expect(state.level).toBe(9);
    state = nextLevel(state, true, { ...DEFAULT_ADAPTIVE, ...options });
    expect(state.level).toBe(11);
    state = nextLevel(state, false, { ...DEFAULT_ADAPTIVE, ...options });
    expect(state.level).toBe(10);
    // The normal 3-up / 2-down guide still steps by one.
    expect(nextLevel({ level: 5, streak: 2, misses: 0 }, true).level).toBe(6);
  });

  it('tracks streaks on the ladder object, with the fast bonus', () => {
    const ladder = new AdaptiveLadder(4);
    ladder.record(true);
    expect(ladder.correctStreak).toBe(1);
    ladder.record(true);
    expect(ladder.correctStreak).toBe(2);
    expect(ladder.level).toBe(4);
    ladder.record(true);
    expect(ladder.level).toBe(5);
    expect(ladder.correctStreak).toBe(0);
    ladder.record(false);
    expect(ladder.missStreak).toBe(1);
    ladder.record(false);
    expect(ladder.level).toBe(4);
    expect(ladder.missStreak).toBe(0);

    ladder.record(true, { fast: true });
    ladder.record(true, { fast: true });
    expect(ladder.level).toBe(5);
  });
});

describe('find your level (first session)', () => {
  it('five correct answers climb from 7 to 17, and every area keeps its own level', () => {
    const ladders = new SkillLadders({ speed: 7 }, 4, levelCheck.ladder);
    for (let i = 0; i < 5; i++) ladders.record('speed', true);
    expect(ladders.levelFor('speed')).toBe(17);
    // An area with no start level uses the fallback given to the ladders.
    expect(ladders.levelFor('memory')).toBe(4);
  });

  it('misses bring the level down one at a time', () => {
    const ladders = new SkillLadders({ logic: 7 }, 4, levelCheck.ladder);
    ladders.record('logic', false);
    expect(ladders.levelFor('logic')).toBe(6);
    ladders.record('logic', true);
    ladders.record('logic', true);
    expect(ladders.levelFor('logic')).toBe(10);
  });

  it('the level check saves a level for each skill area it asked about', () => {
    const events = [
      makeTrialEvent(true, 1000, 700, { mixDomain: 'memory', mixGame: 'light-the-tiles' }),
      makeTrialEvent(false, 2000, undefined, { mixDomain: 'memory', mixGame: 'light-the-tiles' }),
      makeTrialEvent(true, 3000, 900, { mixDomain: 'logic', mixGame: 'mental-maths' }),
      makeTrialEvent(true, 4000, 900, { mixDomain: 'logic', mixGame: 'mental-maths' }),
    ];
    const scored = levelCheck.score(events, { level: 1, levels: { memory: 8, logic: 13 } });
    const byDomain = scored.extra!.byDomain as Record<
      string,
      { accuracy: number; trials: number; correct: number; level: number }
    >;
    expect(byDomain.memory).toMatchObject({ accuracy: 0.5, trials: 2, correct: 1, level: 8 });
    expect(byDomain.logic).toMatchObject({ accuracy: 1, trials: 2, correct: 2, level: 13 });
    // The overall level is the mean of the areas that were asked.
    expect(scored.level).toBe(11);
  });
});

describe('bigger question banks', () => {
  it('Quick Maths grows its numbers with level', () => {
    const low: number[] = [];
    const high: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      low.push(Number(mentalMaths.createRound(1, makeRng(seed), 0).prompt.en.replace(/\D+/g, ' ').trim().split(' ')[0]));
      high.push(mentalMaths.createRound(20, makeRng(seed), 0).answer);
    }
    expect(Math.max(...low)).toBeLessThanOrEqual(18);
    expect(Math.max(...high)).toBeGreaterThanOrEqual(100);
    const answers = Array.from({ length: 50 }, (_, i) => mentalMaths.createRound(12, makeRng(`m-${i}`), 0).answer);
    expect(new Set(answers).size).toBeGreaterThan(10);
    for (const level of [1, 5, 10, 15, 20]) {
      for (let i = 0; i < 20; i++) {
        const round = mentalMaths.createRound(level, makeRng(`x-${level}-${i}`), 0);
        expect(Number.isInteger(round.answer)).toBe(true);
        expect(round.answer).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('Light the Tiles follows the 3×3 to 5×5 ladder', () => {
    expect(tilesFor(1)).toEqual({ size: 3, count: 3 });
    expect(tilesFor(9)).toEqual({ size: 4, count: 5 });
    expect(tilesFor(20)).toEqual({ size: 5, count: 7 });
    const round = lightTiles.createRound(20, makeRng(3), 0);
    expect(round.sequence).toHaveLength(7);
    expect(new Set(round.sequence).size).toBe(7);
    expect(Math.max(...round.sequence)).toBeLessThan(25);
  });

  it('Find the Fruit has exactly one right answer for each rule', () => {
    for (let seed = 0; seed < 80; seed++) {
      const round = buildFindRound(1 + (seed % 20), makeRng(`find-${seed}`));
      expect(round.items.length).toBeGreaterThanOrEqual(4);
      expect(new Set(round.items.map((i) => i.emoji)).size).toBe(round.items.length);
      const target = round.items[round.correctIndex]!;
      const answer = round.answer;
      expect(target).toEqual(answer);
    }
  });

  it('Word Jumble letters make the word and never come already sorted', () => {
    for (let level = 1; level <= 20; level += 3) {
      for (let i = 0; i < 10; i++) {
        const round = wordJumble.createRound(level, makeRng(`j-${level}-${i}`), 0);
        expect(round.letters.slice().sort().join('')).toBe(round.word.split('').sort().join(''));
        expect(round.letters.join('')).not.toBe(round.word);
        expect(round.word.length).toBe(jumbleLengthFor(level));
      }
    }
  });

  it('Rabbit and Gun swaps the two hands on every step', () => {
    for (const level of [1, 8, 20]) {
      const round = handSwitch.createRound(level, makeRng('h'), 0);
      expect(round.steps.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < round.steps.length; i++) {
        expect(round.steps[i]!.a).toBe(round.steps[i - 1]!.b);
        expect(round.steps[i]!.b).toBe(round.steps[i - 1]!.a);
      }
      expect(round.steps[0]!.a).not.toBe(round.steps[0]!.b);
    }
  });
});

describe('separate level for each skill area', () => {
  it('a strong result in one skill area does not change another area', () => {
    const ladders = new SkillLadders({ logic: 6, memory: 2 });
    // Two fast correct answers raise only logic.
    ladders.record('logic', true, { fast: true });
    ladders.record('logic', true, { fast: true });
    expect(ladders.levelFor('logic')).toBe(7);
    expect(ladders.levelFor('memory')).toBe(2);
    // A skill area with no start level uses the fallback (4).
    expect(ladders.levelFor('language')).toBe(4);
    // Two misses lower only memory.
    ladders.record('memory', false);
    ladders.record('memory', false);
    expect(ladders.levelFor('memory')).toBe(1);
    expect(ladders.levelFor('logic')).toBe(7);
    expect(ladders.levels()).toMatchObject({ logic: 7, memory: 1, language: 4 });
  });

  it('one number starts every skill area at that level', () => {
    const ladders = new SkillLadders(3);
    expect(ladders.levelFor('logic')).toBe(3);
    expect(ladders.levelFor('memory')).toBe(3);
    expect(ladders.levels()).toEqual({ logic: 3, memory: 3 });
  });

  it('Daily Mix creates each round at its own skill level and names the skill area', () => {
    const ladders = new SkillLadders(3);
    const rng = createRng('mix-levels');
    const levelsSeen: Record<string, number[]> = {};
    const counts: Record<string, number> = {};
    for (let trial = 0; trial < dailyMix.rounds; trial++) {
      const domain = dailyMix.domainAt!(trial);
      const round = dailyMix.createRound(ladders.levelFor(domain), rng, trial);
      expect(round.mix.domain).toBe(domain);
      (levelsSeen[domain] ??= []).push(ladders.levelFor(domain));
      counts[domain] = (counts[domain] ?? 0) + 1;
      // Logic is always answered fast and right; every other area is missed.
      if (domain === 'logic') ladders.record(domain, true, { fast: true });
      else ladders.record(domain, false);
    }
    // Logic climbs only on its own fast correct answers (2 fast answers = +1 level).
    expect(levelsSeen.logic).toHaveLength(counts.logic!);
    expect(levelsSeen.logic![0]).toBe(3);
    expect(ladders.levelFor('logic')).toBe(3 + Math.floor(counts.logic! / 2));
    // Every area starts at 3 and only its own misses lower it (2 misses = -1 level).
    expect(levelsSeen.memory![0]).toBe(3);
    expect(ladders.levelFor('memory')).toBe(Math.max(1, 3 - Math.floor(counts.memory! / 2)));
    expect(ladders.levelFor('language')).toBe(Math.max(1, 3 - Math.floor(counts.language! / 2)));
    // Motor has four camera rounds, all skipped.
    expect(counts.motor).toBe(4);
    expect(ladders.levelFor('motor')).toBe(1);
  });

  it('Daily Mix scoring stores each skill area level and averages them for the overall level', () => {
    const events = [
      makeTrialEvent(true, 1000, 700, { mixDomain: 'logic', mixGame: 'mental-maths' }),
      makeTrialEvent(true, 2000, 900, { mixDomain: 'logic', mixGame: 'bazaar-maths' }),
      makeTrialEvent(false, 3000, undefined, { mixDomain: 'memory', mixGame: 'light-tiles' }),
    ];
    const scored = dailyMix.score(events, { level: 1, levels: { logic: 8, memory: 3 } });
    const byDomain = scored.extra!.byDomain as Record<
      string,
      { accuracy: number; reactionMs: number; trials: number; correct: number; level: number }
    >;
    expect(byDomain.logic).toMatchObject({ accuracy: 1, trials: 2, correct: 2, level: 8 });
    expect(byDomain.memory).toMatchObject({ accuracy: 0, trials: 1, correct: 0, level: 3 });
    expect(scored.level).toBe(6); // mean of 8 and 3 is 5.5, rounded
    expect(scored.accuracy).toBeCloseTo(2 / 3, 5);

    // Without a levels map, every skill area uses the single level given.
    const plain = dailyMix.score(events, { level: 5 });
    expect(plain.level).toBe(5);
    const plainByDomain = plain.extra!.byDomain as Record<string, { level: number }>;
    expect(plainByDomain.logic!.level).toBe(5);
    expect(plainByDomain.memory!.level).toBe(5);
  });
});

function makeRng(seed: number | string) {
  return createRng(seed);
}
