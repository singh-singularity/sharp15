import { describe, expect, it } from 'vitest';
import {
  REST_DAYS_PER_STREAK,
  UNSEEN_NEED,
  VECTOR_IDS,
  buildSessionPlan,
  createRng,
  dailyMix,
  dailyMixSchedule,
  dailyQuests,
  daysAway,
  levelStep,
  makeDailyMix,
  makeTrialEvent,
  nextLevelFor,
  nextStreakMilestone,
  recommendedLevels,
  recommendPicks,
  streakMilestone,
  streakState,
  vectorSummary,
  type AttemptRecord,
  type Domain,
  type SessionRecord,
} from '../index';

const NOW = new Date('2026-12-30T09:00:00.000Z');

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

function attempt(options: {
  domain: Domain;
  tests?: Record<string, { accuracy: number; level: number }>;
  accuracy?: number;
  level?: number;
  days?: number;
}): AttemptRecord {
  const { domain, tests, accuracy = 0.85, level = 5, days = 0 } = options;
  return {
    id: `a-${Math.random().toString(36).slice(2)}`,
    kind: 'game',
    gameId: 'daily-mix',
    domain,
    level,
    accuracy,
    reactionMs: 900,
    durationS: 60,
    completedAt: daysAgo(days),
    extra: tests
      ? {
          tests: Object.fromEntries(
            Object.entries(tests).map(([id, value]) => [id, { ...value, trials: 2, correct: 1 }]),
          ),
        }
      : undefined,
  };
}

function session(days: number): SessionRecord {
  const at = daysAgo(days);
  return {
    id: `s-${days}`,
    startedAt: at,
    completedAt: at,
    plan: { id: `p-${days}`, createdAt: at, steps: [] },
    attemptIds: [],
  };
}

describe('practice vectors and next level', () => {
  it('uses the 85% target: 90%+ goes up one, under 80% goes down one, else stays', () => {
    expect(levelStep(0.95)).toBe(1);
    expect(levelStep(0.9)).toBe(1);
    expect(levelStep(0.85)).toBe(0);
    expect(levelStep(0.8)).toBe(0);
    expect(levelStep(0.79)).toBe(-1);
    expect(levelStep(0.5)).toBe(-1);
    // After 10+ days away the level eases down by one even after a good day.
    expect(levelStep(1, 10)).toBe(-1);
    expect(levelStep(1, 9)).toBe(1);
    expect(nextLevelFor(0.95, 8)).toBe(9);
    expect(nextLevelFor(0.85, 8)).toBe(8);
    expect(nextLevelFor(0.7, 8)).toBe(7);
    expect(nextLevelFor(1, 20)).toBe(20);
    expect(nextLevelFor(0, 1)).toBe(1);
  });

  it('scores each vector from weighted tests and picks the weakest as focus', () => {
    const summary = vectorSummary(
      [
        attempt({
          domain: 'logic',
          days: 1,
          tests: { 'mental-maths': { accuracy: 1, level: 10 } },
        }),
        attempt({
          domain: 'motor',
          days: 1,
          tests: { 'sit-to-stand': { accuracy: 0.5, level: 6 } },
        }),
      ],
      NOW,
    );
    expect(VECTOR_IDS).toEqual(['cognitive', 'physical', 'hearing', 'eyes']);
    // 100 * (0.85 * 1 + 0.15 * 10 / 20) = 92.5 -> 93
    expect(summary.tests['mental-maths']!.score).toBe(93);
    // 100 * (0.85 * 0.5 + 0.15 * 6 / 20) = 47
    expect(summary.tests['sit-to-stand']!.score).toBe(47);
    expect(summary.scores.cognitive).toBe(93);
    expect(summary.scores.physical).toBe(47);
    expect(summary.scores.hearing).toBe(0);
    expect(summary.focus).toBe('physical');
    expect(summary.vectors.find((v) => v.id === 'physical')!.confidence).toBeGreaterThan(0);
    expect(summary.vectors.find((v) => v.id === 'hearing')!.confidence).toBe(0);
  });

  it('weights a test by its vector weight (a shared test counts in both vectors)', () => {
    const summary = vectorSummary(
      [
        attempt({
          domain: 'speed',
          days: 0,
          tests: {
            'spot-the-match': { accuracy: 1, level: 10 },
            'quick-tap': { accuracy: 0.4, level: 5 },
          },
        }),
      ],
      NOW,
    );
    const spot = summary.tests['spot-the-match']!.score;
    const tap = summary.tests['quick-tap']!.score;
    // Cognitive: spot (w 1.0) + quick tap (w 0.8).
    const expected = Math.round((spot * 1.0 + tap * 0.8) / 1.8);
    expect(summary.scores.cognitive).toBe(expected);
    // Eyes uses a smaller spot weight (0.6).
    expect(summary.vectors.find((v) => v.id === 'eyes')!.tests).toEqual([
      { testId: 'spot-the-match', weight: 0.6, score: spot },
    ]);
    // The weaker test has the higher practice need.
    expect(summary.tests['quick-tap']!.need).toBeGreaterThan(
      summary.tests['spot-the-match']!.need,
    );
  });

  it('counts a recent attempt much more than an old one (7-day half-life)', () => {
    const summary = vectorSummary(
      [
        attempt({
          domain: 'memory',
          days: 28,
          tests: { 'light-the-tiles': { accuracy: 0.1, level: 5 } },
        }),
        attempt({
          domain: 'memory',
          days: 0,
          tests: { 'light-the-tiles': { accuracy: 1, level: 5 } },
        }),
      ],
      NOW,
    );
    const acc = summary.tests['light-the-tiles']!.accuracy;
    expect(acc).toBeGreaterThan(0.93);
    expect(acc).toBeLessThan(1);
  });

  it('reads old domain-only attempts through the fallback weights', () => {
    const summary = vectorSummary([attempt({ domain: 'hearing', days: 1, accuracy: 0.9, level: 5 })], NOW);
    expect(summary.tests['domain:hearing']!.accuracy).toBe(0.9);
    expect(summary.scores.hearing).toBeGreaterThan(0);
    expect(summary.scores.cognitive).toBe(0);
  });

  it('starts each skill area at the last level moved by recent accuracy', () => {
    const levels = recommendedLevels(
      [
        attempt({
          domain: 'memory',
          days: 1,
          tests: { 'light-the-tiles': { accuracy: 0.95, level: 8 } },
        }),
        attempt({
          domain: 'logic',
          days: 1,
          tests: { 'mental-maths': { accuracy: 0.6, level: 9 } },
        }),
        attempt({
          domain: 'pattern',
          days: 1,
          tests: { 'what-comes-next': { accuracy: 0.85, level: 6 } },
        }),
      ],
      NOW,
    );
    expect(levels.memory).toBe(9);
    expect(levels.logic).toBe(8);
    expect(levels.pattern).toBe(6);
    expect(levels.language).toBe(3);
    expect(levels.motor).toBe(3);

    const afterBreak = recommendedLevels(
      [attempt({ domain: 'memory', days: 12, tests: { 'light-the-tiles': { accuracy: 1, level: 8 } } })],
      NOW,
    );
    expect(afterBreak.memory).toBe(7);
  });
});

describe('next-day recommendation', () => {
  function richAttempts(): AttemptRecord[] {
    return [
      // Memory: card pairs is weak, light the tiles is strong.
      attempt({
        domain: 'memory',
        days: 1,
        tests: {
          'light-the-tiles': { accuracy: 1, level: 8 },
          'card-pairs': { accuracy: 0.4, level: 6 },
        },
      }),
      // Physical: stand and sit is weak; mirror the pose is strong.
      attempt({
        domain: 'motor',
        days: 1,
        tests: {
          'mirror-the-pose': { accuracy: 1, level: 8 },
          'sit-to-stand': { accuracy: 0.5, level: 6 },
        },
      }),
    ];
  }

  it('picks the game that needs practice most in each skill area', () => {
    const picks = recommendPicks(richAttempts(), NOW, 0);
    expect(picks.thinking?.memory).toBe('card-pairs');
    // Nothing was played for logic: a new game is chosen (not a null pick).
    expect(picks.thinking?.logic).toBeTruthy();
    expect(picks.cameras).toContain('sit-to-stand');
    expect(picks.cameras).toHaveLength(4);
    expect(new Set(picks.cameras).size).toBe(4);
    expect(picks.cameras).not.toContain('mirror-the-pose');
  });

  it('the schedule follows the picks and still has 4 different camera rounds', () => {
    const picks = recommendPicks(richAttempts(), NOW, 0);
    const schedule = dailyMixSchedule(3, picks);
    expect(schedule.some((r) => r.game.id === 'card-pairs')).toBe(true);
    const cameras = schedule.filter((r) => r.game.domain === 'motor');
    expect(cameras).toHaveLength(4);
    expect(cameras.map((r) => r.game.id)).toContain('sit-to-stand');
    expect(new Set(cameras.map((r) => r.game.id)).size).toBe(4);
    // An unknown game id in the picks falls back to the normal rotation.
    const fallback = dailyMixSchedule(3, { thinking: { memory: 'no-such-game' }, cameras: ['nope'] });
    expect(fallback.filter((r) => r.game.domain === 'motor')).toHaveLength(4);
  });

  it('makeDailyMix uses the picks and scoring keeps per-game tests', () => {
    const picks = recommendPicks(richAttempts(), NOW, 0);
    const game = makeDailyMix(1, picks);
    const rng = createRng('picks');
    const ids = new Set<string>();
    for (let trial = 0; trial < game.rounds; trial++) {
      ids.add(game.createRound(5, rng, trial).mix.gameId);
    }
    expect(ids.has('card-pairs')).toBe(true);
    expect(ids.has('sit-to-stand')).toBe(true);

    const events = [
      makeTrialEvent(true, 1000, 700, { mixDomain: 'logic', mixGame: 'mental-maths' }),
      makeTrialEvent(false, 2000, 900, { mixDomain: 'logic', mixGame: 'mental-maths' }),
      makeTrialEvent(true, 3000, 900, { mixDomain: 'logic', mixGame: 'bazaar-maths' }),
    ];
    const scored = dailyMix.score(events, { level: 1, levels: { logic: 8 } });
    const byDomain = scored.extra!.byDomain as Record<
      string,
      { tests: Record<string, { accuracy: number; trials: number; level: number }> }
    >;
    expect(byDomain.logic!.tests['mental-maths']).toMatchObject({ accuracy: 0.5, trials: 2, level: 8 });
    expect(byDomain.logic!.tests['bazaar-maths']).toMatchObject({ accuracy: 1, trials: 1, level: 8 });
  });

  it('the session plan stores picks and ignores today’s own play when choosing them', () => {
    const prior = richAttempts();
    const todayBad = attempt({
      domain: 'memory',
      days: 0,
      tests: { 'light-the-tiles': { accuracy: 0, level: 8 } },
    });
    const a = buildSessionPlan({ now: NOW, rng: createRng(7), attempts: prior });
    const b = buildSessionPlan({ now: NOW, rng: createRng(7), attempts: [...prior, todayBad] });
    expect(a.steps[0]!.picks).toEqual(b.steps[0]!.picks);
    expect(a.steps[0]!.picks?.thinking?.memory).toBe('card-pairs');
    expect(a.steps[0]!.rounds).toBe(makeDailyMix(a.steps[0]!.variant!, a.steps[0]!.picks).rounds);
    expect(UNSEEN_NEED).toBeGreaterThan(0);
  });
});

describe('streak rest days, milestones and little goals', () => {
  it('a missed day uses one rest day and keeps the streak', () => {
    const state = streakState([session(1), session(3)], NOW);
    expect(state.days).toBe(2);
    expect(state.restDaysUsed).toBe(1);
    expect(state.restDaysLeft).toBe(REST_DAYS_PER_STREAK - 1);
    expect(state.activeToday).toBe(false);
  });

  it('two missed days in one streak still hold; three in a row break it', () => {
    const twoGaps = streakState([session(0), session(3)], NOW);
    expect(twoGaps.days).toBe(2);
    expect(twoGaps.restDaysUsed).toBe(2);
    expect(twoGaps.restDaysLeft).toBe(0);

    const broken = streakState([session(0), session(4)], NOW);
    expect(broken.days).toBe(1);
    expect(broken.restDaysUsed).toBe(0);
    expect(broken.activeToday).toBe(true);
  });

  it('no play today or yesterday means no streak (rest days never start one)', () => {
    expect(streakState([session(3), session(4)], NOW).days).toBe(0);
    expect(streakState([], NOW).days).toBe(0);
  });

  it('names milestone days and ignores other days', () => {
    expect(streakMilestone(7)).toBe(7);
    expect(streakMilestone(30)).toBe(30);
    expect(streakMilestone(8)).toBeNull();
    expect(streakMilestone(0)).toBeNull();
  });

  it('shows how many days are left to the next streak badge', () => {
    expect(nextStreakMilestone(0)).toBeNull();
    expect(nextStreakMilestone(1)).toEqual({ days: 3, toGo: 2 });
    expect(nextStreakMilestone(7)).toEqual({ days: 14, toGo: 7 });
    expect(nextStreakMilestone(9)).toEqual({ days: 14, toGo: 5 });
    expect(nextStreakMilestone(13)).toEqual({ days: 14, toGo: 1 });
    expect(nextStreakMilestone(365)).toBeNull();
  });

  it('sets today’s three little goals from today’s play only', () => {
    expect(dailyQuests([], [], NOW).map((q) => q.done)).toEqual([false, false, false]);
    const withMove = dailyQuests(
      [attempt({ domain: 'motor', days: 0 }), attempt({ domain: 'memory', days: 1 })],
      [session(1)],
      NOW,
    );
    expect(withMove.find((q) => q.id === 'warmStart')!.done).toBe(true);
    expect(withMove.find((q) => q.id === 'bodyMove')!.done).toBe(true);
    expect(withMove.find((q) => q.id === 'dailySession')!.done).toBe(false);
    const allDone = dailyQuests([attempt({ domain: 'motor', days: 0 })], [session(0)], NOW);
    expect(allDone.every((q) => q.done)).toBe(true);
  });

  it('counts the days away for the welcome-back message', () => {
    expect(daysAway([], NOW)).toBeNull();
    expect(daysAway([session(0)], NOW)).toBe(0);
    expect(daysAway([session(4)], NOW)).toBe(4);
  });
});
