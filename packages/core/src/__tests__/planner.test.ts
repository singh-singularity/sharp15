import { describe, expect, it } from 'vitest';
import { pickGames, recentlyPlayedDomains, PLANNER_WINDOW_HOURS } from '../planner';
import { createRng } from '../rng';
import {
  ALL_GAMES,
  BANK_TYPES,
  GAME_BY_ID,
  SLOT_GAMES,
  buildSessionPlan,
  DAILY_MIX_DOMAINS,
  LEVEL_CHECK_CAMERA_ROUNDS,
  LEVEL_CHECK_QUESTIONS,
  LEVEL_CHECK_PER_TYPE,
  dailyMix,
  dailyMixSchedule,
  levelCheck,
  makeDailyMix,
} from '../index';
import type { AttemptRecord, Domain, GameDefinition } from '../types';

const NOW = new Date('2026-12-29T09:00:00.000Z');

function attempt(domain: Domain, hoursAgo: number, id = Math.random().toString(36)): AttemptRecord {
  return {
    id,
    kind: 'game',
    gameId: `game-${domain}`,
    domain,
    level: 5,
    accuracy: 0.8,
    reactionMs: 900,
    durationS: 60,
    completedAt: new Date(NOW.getTime() - hoursAgo * 3600 * 1000).toISOString(),
  };
}

const dummy: GameDefinition<{ kind: 'choice'; prompt: { en: string; hi: string }; options: []; correctIndex: number }> = {
  id: 'dummy-game',
  domain: 'logic',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 2,
  title: { en: 'Dummy', hi: 'डमी' },
  instructions: { en: 'A dummy game.', hi: 'एक डमी खेल।' },
  createRound: () => ({ kind: 'choice', prompt: { en: 'Pick', hi: 'चुनिए' }, options: [], correctIndex: 0 }),
  score: () => ({ accuracy: 1, reactionMs: 0, level: 1, durationS: 1 }),
};

describe('session planner', () => {
  it('skips domains played in the last 48 hours', () => {
    const recent = [attempt('memory', 2), attempt('speed', 20)];
    const played = recentlyPlayedDomains(recent, NOW);
    expect(played.has('memory')).toBe(true);
    expect(played.has('speed')).toBe(true);
    expect(played.has('logic')).toBe(false);

    for (let seed = 1; seed <= 20; seed++) {
      const picked = pickGames(SLOT_GAMES, recent, NOW, createRng(seed), 3);
      expect(picked).toHaveLength(3);
      expect(picked.some((g) => g.domain === 'memory' || g.domain === 'speed')).toBe(false);
    }
  });

  it('picks three different domains', () => {
    const picked = pickGames(SLOT_GAMES, [attempt('memory', 1)], NOW, createRng('x'), 3);
    expect(new Set(picked.map((g) => g.domain)).size).toBe(3);
  });

  it('ignores attempts older than the 48h window', () => {
    const recent = [attempt('memory', PLANNER_WINDOW_HOURS + 1)];
    expect(recentlyPlayedDomains(recent, NOW).size).toBe(0);
    const picked = pickGames(SLOT_GAMES, recent, NOW, createRng(7), 3);
    expect(picked).toHaveLength(3);
  });

  it('prefers the least recently played domains when every domain is fresh-blocked', () => {
    const recent = [
      attempt('logic', 1),
      attempt('memory', 5),
      attempt('speed', 10),
      attempt('pattern', 12),
      attempt('attention', 20),
      attempt('language', 30),
      attempt('hearing', 40),
      attempt('spatial', 45),
      attempt('motor', 50),
    ];
    const picked = pickGames(SLOT_GAMES, recent, NOW, createRng(3), 3);
    expect(picked.map((g) => g.domain).sort()).toEqual(['hearing', 'motor', 'spatial']);
  });

  it('returns fewer games only when the pool is smaller than the count', () => {
    expect(pickGames([dummy], [], NOW, createRng(1), 3)).toHaveLength(1);
  });

  it('a new dummy game plugs in with fewer than 50 lines and no registry edit', () => {
    const playedDomains: Domain[] = ['memory', 'speed', 'pattern', 'attention', 'language', 'hearing', 'spatial', 'motor'];
    const recent = playedDomains.map((d) => attempt(d, 1, `a-${d}`));
    const pool = [dummy, ...SLOT_GAMES.filter((g) => g.domain !== 'logic')];
    const picked = pickGames(pool, recent, NOW, createRng(5), 3);
    expect(picked[0]).toBe(dummy);
    expect(picked).toHaveLength(3);
  });

  it('builds the single Daily Mix session for a returning player: one mixed game, then recap', () => {
    const plan = buildSessionPlan({ now: NOW, rng: createRng(42), attempts: [attempt('memory', 1)] });
    expect(plan.steps.map((s) => s.kind)).toEqual(['game', 'recap']);
    expect(plan.steps[0]!.gameId).toBe('daily-mix');
    expect(typeof plan.steps[0]!.variant).toBe('number');
    expect(plan.steps[0]!.rounds).toBe(
      makeDailyMix(plan.steps[0]!.variant!, plan.steps[0]!.picks).rounds,
    );
    expect(plan.steps[0]!.picks?.cameras).toHaveLength(4);
    expect(plan.steps[0]!.picks?.thinking?.memory).toBeTruthy();
    expect(GAME_BY_ID.get('daily-mix')).toBeDefined();
    expect(ALL_GAMES.some((g) => g.id === 'daily-mix')).toBe(true);
  });

  it('each daily mix asks 1–3 questions per game and rotates four camera rounds', () => {
    const gamesToday = new Set<string>();
    for (let variant = 0; variant < 8; variant++) {
      const schedule = dailyMixSchedule(variant);
      expect(schedule.length).toBeGreaterThanOrEqual(20);
      expect(schedule.length).toBeLessThanOrEqual(28);
      const motorRounds = schedule.filter((r) => r.game.domain === 'motor');
      expect(motorRounds).toHaveLength(4);
      expect(new Set(motorRounds.map((r) => r.game.id)).size).toBe(4);
      // Every thinking skill area appears once.
      const domains = new Set(schedule.map((r) => r.game.domain));
      expect([...domains].sort()).toEqual([...DAILY_MIX_DOMAINS].sort());
      // A game's questions come in a row, so its set is 2–3 questions.
      for (let i = 0; i < schedule.length; ) {
        let j = i;
        while (j < schedule.length && schedule[j]!.game.id === schedule[i]!.game.id) j++;
        const len = j - i;
        const longGame = ['card-pairs', 'shopping-list', 'warm-up'].includes(schedule[i]!.game.id);
        if (schedule[i]!.game.domain !== 'motor' && !longGame) {
          expect(len).toBeGreaterThanOrEqual(2);
          expect(len).toBeLessThanOrEqual(3);
        }
        i = j;
      }
      gamesToday.add(schedule.map((r) => r.game.id).join(','));
    }
    // Different variants really do give different sets of games.
    expect(gamesToday.size).toBeGreaterThan(4);
  });

  it('gives a new player the 64-round level check first: 60 questions and four hand rounds', () => {
    const plan = buildSessionPlan({ now: NOW, rng: createRng(42), attempts: [] });
    expect(plan.steps.map((s) => s.kind)).toEqual(['game', 'recap']);
    expect(plan.steps[0]!.gameId).toBe('level-check');
    expect(plan.steps[0]!.rounds).toBe(levelCheck.rounds);
    expect(levelCheck.rounds).toBe(LEVEL_CHECK_QUESTIONS + LEVEL_CHECK_CAMERA_ROUNDS);
    expect(levelCheck.rounds).toBeGreaterThan(50);
    expect(levelCheck.rounds).toBe(64);
    expect(GAME_BY_ID.get('level-check')).toBeDefined();
    expect(SLOT_GAMES.some((g) => g.id === 'level-check')).toBe(false);
  });

  it('the level check asks each of ten question types six times and adds four hand camera rounds', () => {
    const rng = createRng('check');
    const typeCounts: Record<string, number> = {};
    const domainCounts: Record<string, number> = {};
    const played: string[] = [];
    for (let trial = 0; trial < levelCheck.rounds; trial++) {
      const domain = levelCheck.domainAt!(trial);
      const round = levelCheck.createRound(10, rng, trial);
      expect(round.mix.domain).toBe(domain);
      expect(round.mix.gameId).toBeTruthy();
      expect(round.mix.title.en.length).toBeGreaterThan(0);
      expect(round.mix.title.hi.length).toBeGreaterThan(0);
      if (domain === 'motor') {
        expect(round.kind).not.toBe('choice');
      } else {
        expect(round.kind).toBe('choice');
        expect(round.options).toHaveLength(4);
        expect(round.bank.typeId).toBe(round.mix.gameId);
      }
      typeCounts[round.mix.gameId] = (typeCounts[round.mix.gameId] ?? 0) + 1;
      domainCounts[domain] = (domainCounts[domain] ?? 0) + 1;
      played.push(domain);
    }
    for (const type of BANK_TYPES) {
      expect(typeCounts[type.id]).toBe(LEVEL_CHECK_PER_TYPE);
    }
    expect(Object.keys(domainCounts).sort()).toEqual(
      ['attention', 'hearing', 'language', 'logic', 'memory', 'motor', 'pattern', 'speed', 'spatial'].sort(),
    );
    for (const [domain, count] of Object.entries(domainCounts)) {
      expect(count).toBeGreaterThanOrEqual(4);
      if (domain === 'motor') expect(count).toBe(LEVEL_CHECK_CAMERA_ROUNDS);
    }
    // The 64 rounds cover all ten question types; camera rounds are never together.
    expect(played).toHaveLength(64);
    for (let i = 1; i < played.length; i++) {
      expect(played[i] === 'motor' && played[i - 1] === 'motor').toBe(false);
    }
  });

  it('the Daily Mix covers all nine skill areas', () => {
    expect([...DAILY_MIX_DOMAINS].sort()).toEqual(
      ['attention', 'hearing', 'language', 'logic', 'memory', 'motor', 'pattern', 'speed', 'spatial'].sort(),
    );
    const rng = createRng('mix');
    for (let trial = 0; trial < dailyMix.rounds; trial++) {
      const round = dailyMix.createRound(6, rng, trial);
      expect(round.mix.gameId).toBeTruthy();
      expect(round.mix.title.en.length).toBeGreaterThan(0);
      expect(round.mix.title.hi.length).toBeGreaterThan(0);
    }
  });
});

describe('registry', () => {
  it('has unique ids', () => {
    const ids = ALL_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every domain has at least two playable games', () => {
    const domains: Domain[] = ['memory', 'speed', 'pattern', 'attention', 'logic', 'language', 'hearing', 'spatial', 'motor'];
    for (const domain of domains) {
      expect(ALL_GAMES.filter((g) => g.domain === domain).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('every game has both languages, levels 1–20 and at least one round', () => {
    for (const game of ALL_GAMES) {
      expect(game.levels).toEqual([1, 20]);
      expect(game.rounds).toBeGreaterThanOrEqual(1);
      for (const text of [game.title, game.instructions]) {
        expect(text.en.trim().length).toBeGreaterThan(0);
        expect(text.hi.trim().length).toBeGreaterThan(0);
      }
      expect(game.inputs.length).toBeGreaterThan(0);
    }
  });
});
