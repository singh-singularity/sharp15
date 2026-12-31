import { describe, expect, it } from 'vitest';
import { bestStreak, mostImprovedDomain } from '../history';
import type { AttemptRecord, Domain, SessionRecord } from '../types';

function session(day: number): SessionRecord {
  const at = new Date(2026, 11, day, 9, 0, 0).toISOString();
  return {
    id: `s-${day}`,
    startedAt: at,
    completedAt: at,
    plan: { id: `p-${day}`, createdAt: at, steps: [] },
    attemptIds: [],
  };
}

function attempt(domain: Domain, day: number, accuracy: number, level = 5): AttemptRecord {
  return {
    id: `a-${domain}-${day}-${accuracy}`,
    kind: 'game',
    gameId: 'daily-mix',
    domain,
    level,
    accuracy,
    reactionMs: 900,
    durationS: 60,
    completedAt: new Date(2026, 11, day, 9, 0, 0).toISOString(),
  };
}

const NOW = new Date(2026, 11, 30, 9, 0, 0);

describe('bestStreak', () => {
  it('finds the longest run of days with a finished session', () => {
    const sessions = [
      session(1),
      session(2),
      session(3),
      session(5),
      session(6),
      session(7),
      session(8),
      session(10),
    ];
    expect(bestStreak(sessions)).toBe(4);
  });

  it('counts finished sessions only, and is 0 with none', () => {
    const open: SessionRecord = { ...session(1), completedAt: null };
    expect(bestStreak([open])).toBe(0);
    expect(bestStreak([])).toBe(0);
    expect(bestStreak([session(4)])).toBe(1);
  });
});

describe('mostImprovedDomain', () => {
  it('names the skill area with the biggest rise from last week', () => {
    const attempts = [
      // Words (language): 0.5 accuracy last week, 0.9 this week.
      attempt('language', 18, 0.5),
      attempt('language', 26, 0.9),
      // Memory: a small rise.
      attempt('memory', 18, 0.7),
      attempt('memory', 26, 0.75),
      // Logic: went down, so it must not be picked.
      attempt('logic', 18, 0.9),
      attempt('logic', 26, 0.5),
    ];
    const best = mostImprovedDomain(attempts, NOW);
    expect(best?.domain).toBe('language');
    expect(best?.delta).toBeGreaterThan(20);
    expect(best?.thisWeek).toBeGreaterThan(best?.before ?? 0);
  });

  it('ignores areas with only one week of data', () => {
    const attempts = [attempt('speed', 26, 0.9), attempt('memory', 18, 0.5)];
    expect(mostImprovedDomain(attempts, NOW)).toBeNull();
  });

  it('returns null when nothing improved', () => {
    const attempts = [attempt('logic', 18, 0.9), attempt('logic', 26, 0.9)];
    expect(mostImprovedDomain(attempts, NOW)).toBeNull();
  });
});
