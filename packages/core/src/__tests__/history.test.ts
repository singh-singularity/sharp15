import { describe, expect, it } from 'vitest';
import {
  aggregateByDomain,
  compositeScore,
  currentStreak,
  dailySeries,
  domainScoreOf,
  filterByRange,
  localDateKey,
  rangeStart,
  rhythmInfo,
} from '../history';
import { buildWeeklyReport } from '../reports';
import { scoreTrials } from '../scoring';
import type { AttemptRecord, GameEvent, SessionRecord } from '../types';

const NOW = new Date(2026, 11, 29, 10, 0, 0); // local time, 29 Dec 2026

function at(daysAgo: number, hour = 9): Date {
  const d = new Date(NOW);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function attempt(daysAgo: number, domain: AttemptRecord['domain'], accuracy: number, level: number, gameId = `g-${domain}`): AttemptRecord {
  return {
    id: `${domain}-${daysAgo}-${accuracy}`,
    kind: 'game',
    gameId,
    domain,
    level,
    accuracy,
    reactionMs: 800,
    durationS: 60,
    completedAt: at(daysAgo).toISOString(),
  };
}

function session(daysAgo: number, completed = true): SessionRecord {
  return {
    id: `s-${daysAgo}`,
    startedAt: at(daysAgo).toISOString(),
    completedAt: completed ? at(daysAgo, 9).toISOString() : null,
    plan: { id: `p-${daysAgo}`, createdAt: at(daysAgo).toISOString(), steps: [] },
    attemptIds: [],
  };
}

describe('scoring utilities', () => {
  it('computes accuracy, reaction time and duration from trial events', () => {
    const events: GameEvent[] = [
      { type: 'trial', t: 1000, correct: true, reactionMs: 600 },
      { type: 'trial', t: 3000, correct: true, reactionMs: 1000 },
      { type: 'trial', t: 5000, correct: false, reactionMs: 1500 },
      { type: 'trial', t: 7000, correct: true },
    ];
    const result = scoreTrials(events, 7);
    expect(result.accuracy).toBe(0.75);
    expect(result.reactionMs).toBe(800);
    expect(result.durationS).toBe(6);
    expect(result.level).toBe(7);
    expect(result.extra).toMatchObject({ trials: 4, correct: 3 });
  });

  it('returns zero accuracy when nothing was scored', () => {
    expect(scoreTrials([], 3).accuracy).toBe(0);
  });

  it('domain score is 0..100 and grows with accuracy', () => {
    expect(domainScoreOf(1, 20)).toBe(100);
    expect(domainScoreOf(0, 1)).toBe(1);
    expect(domainScoreOf(0.8, 10)).toBeGreaterThan(domainScoreOf(0.5, 10));
  });
});

describe('history ranges', () => {
  const attempts = [
    attempt(0, 'memory', 0.9, 8),
    attempt(0, 'memory', 0.7, 6),
    attempt(0, 'speed', 1, 10),
    attempt(3, 'memory', 0.5, 4),
    attempt(10, 'logic', 0.6, 5),
    attempt(45, 'pattern', 0.8, 9),
  ];

  it('1d means today from local midnight', () => {
    const start = rangeStart('1d', NOW)!;
    expect(start.getHours()).toBe(0);
    expect(filterByRange(attempts, '1d', NOW)).toHaveLength(3);
  });

  it('7d and 30d cut at the right days', () => {
    expect(filterByRange(attempts, '7d', NOW)).toHaveLength(4);
    expect(filterByRange(attempts, '30d', NOW)).toHaveLength(5);
    expect(filterByRange(attempts, 'all', NOW)).toHaveLength(6);
  });

  it('aggregates per domain with the right means', () => {
    const summaries = aggregateByDomain(attempts, '1d', NOW);
    const memory = summaries.find((s) => s.domain === 'memory')!;
    expect(memory.plays).toBe(2);
    expect(memory.accuracy).toBe(0.8);
    expect(memory.level).toBe(7);
    expect(memory.score).toBe(domainScoreOf(0.8, 7));
    expect(compositeScore(summaries)).toBe(Math.round((memory.score + domainScoreOf(1, 10)) / 2));
  });

  it('daily series matches the raw attempts day by day', () => {
    const series = dailySeries(attempts, '7d', NOW);
    expect(series).toHaveLength(7);
    const today = series[series.length - 1]!;
    expect(today.date).toBe(localDateKey(NOW));
    expect(today.plays).toBe(3);
    const memoryScore = domainScoreOf(0.8, 7);
    expect(today.score).toBe(Math.round((memoryScore + domainScoreOf(1, 10)) / 2));
    const threeDaysAgo = series.find((p) => p.date === localDateKey(at(3)))!;
    expect(threeDaysAgo.plays).toBe(1);
    expect(threeDaysAgo.score).toBe(domainScoreOf(0.5, 4));
    expect(series.filter((p) => p.plays === 0)).toHaveLength(5);
  });

  it('streaks count consecutive completed days ending today or yesterday', () => {
    const sessions = [session(0), session(1), session(2), session(4)];
    expect(currentStreak(sessions, NOW)).toBe(3);
    expect(currentStreak([session(1), session(2)], NOW)).toBe(2);
    expect(currentStreak([session(2)], NOW)).toBe(0);
    expect(currentStreak([session(0, false)], NOW)).toBe(0);
  });
});

describe('weekly report', () => {
  it('summarises sessions, days and domain scores', () => {
    const sessions = [session(0), session(1), session(2)];
    const attempts = [attempt(0, 'memory', 1, 20), attempt(1, 'speed', 0.5, 1), attempt(9, 'logic', 1, 20)];
    const report = buildWeeklyReport(sessions, attempts, NOW);
    expect(report.daysUsed).toBe(3);
    expect(report.sessionsCompleted).toBe(3);
    expect(report.domains.map((d) => d.domain).sort()).toEqual(['memory', 'speed']);
    expect(report.composite).toBe(Math.round((100 + domainScoreOf(0.5, 1)) / 2));
    expect(report.shareText).toContain('Days used: 3/7');
    expect(report.shareText).toContain('does not prevent, treat or diagnose');
    expect(report.summary.en).toContain('3 of 7 days');
    expect(report.summary.hi).toContain('3');
  });
});

describe('rhythm (4-week foundation, then a booster week every 3 months)', () => {
  const created = new Date(2026, 0, 1, 8, 0, 0);
  it('foundation for the first 4 weeks', () => {
    expect(rhythmInfo(created.toISOString(), new Date(2026, 0, 10)).phase).toBe('foundation');
    expect(rhythmInfo(created.toISOString(), new Date(2026, 0, 10)).week).toBe(2);
    expect(rhythmInfo(created.toISOString(), new Date(2026, 0, 28)).phase).toBe('foundation');
  });
  it('then maintenance, with a 1-week booster every 13 weeks', () => {
    // Day 28 is the start of the maintenance cycle: day 0..6 → booster.
    expect(rhythmInfo(created.toISOString(), new Date(2026, 0, 29)).phase).toBe('booster');
    expect(rhythmInfo(created.toISOString(), new Date(2026, 1, 15)).phase).toBe('maintenance');
    // 91 days after day 28 → next booster week.
    expect(rhythmInfo(created.toISOString(), new Date(2026, 0, 1 + 28 + 91 + 2)).phase).toBe('booster');
  });
});
