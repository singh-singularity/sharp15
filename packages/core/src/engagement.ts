import { localDateKey, startOfLocalDay } from './history';
import type { AttemptRecord, SessionRecord } from './types';

/** Each streak allows this many missed days without breaking. */
export const REST_DAYS_PER_STREAK = 2;

export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365] as const;

export interface StreakState {
  /** Days played in the current streak (rest days do not add a day). */
  days: number;
  /** Rest days used inside the current streak. */
  restDaysUsed: number;
  /** Rest days still free in the current streak. */
  restDaysLeft: number;
  restDaysAllowed: number;
  activeToday: boolean;
}

/**
 * Current streak with rest days, like a Duolingo streak freeze but automatic.
 * A missed day inside a streak uses one rest day. After two missed days in the
 * same streak (three in a row), the streak starts again.
 */
export function streakState(sessions: readonly SessionRecord[], now: Date): StreakState {
  const empty: StreakState = {
    days: 0,
    restDaysUsed: 0,
    restDaysLeft: REST_DAYS_PER_STREAK,
    restDaysAllowed: REST_DAYS_PER_STREAK,
    activeToday: false,
  };
  const done = new Set(
    sessions
      .filter((s) => s.completedAt)
      .map((s) => localDateKey(new Date(s.completedAt as string))),
  );
  const todayKey = localDateKey(now);
  const activeToday = done.has(todayKey);
  const yesterday = startOfLocalDay(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const startKey = activeToday ? todayKey : localDateKey(yesterday);
  if (!done.has(startKey)) return { ...empty, activeToday };

  // Played days from the most recent one backwards (yyyy-mm-dd sorts by date).
  const played = [...done].filter((key) => key <= startKey).sort().reverse();
  let days = 0;
  let rest = 0;
  let prev: Date | null = null;
  for (const key of played) {
    const day = new Date(`${key}T00:00:00`);
    if (prev === null) {
      if (key !== startKey) break;
      days = 1;
      prev = day;
      continue;
    }
    const gap = Math.round((prev.getTime() - day.getTime()) / 86_400_000) - 1;
    if (gap === 0) {
      days += 1;
      prev = day;
      continue;
    }
    if (rest + gap <= REST_DAYS_PER_STREAK) {
      rest += gap;
      days += 1;
      prev = day;
      continue;
    }
    break;
  }
  return {
    days,
    restDaysUsed: rest,
    restDaysLeft: REST_DAYS_PER_STREAK - rest,
    restDaysAllowed: REST_DAYS_PER_STREAK,
    activeToday,
  };
}

/** Streak milestone reached on this exact day count, or null. */
export function streakMilestone(days: number): number | null {
  return (STREAK_MILESTONES as readonly number[]).includes(days) ? days : null;
}

export interface NextMilestone {
  /** The next milestone day count. */
  days: number;
  /** How many more days of play it needs. */
  toGo: number;
}

/** The next milestone ahead of the current streak, or null at the last one. */
export function nextStreakMilestone(days: number): NextMilestone | null {
  if (days <= 0) return null;
  const next = STREAK_MILESTONES.find((m) => m > days);
  return next ? { days: next, toGo: next - days } : null;
}

export type QuestId = 'warmStart' | 'bodyMove' | 'dailySession';

export interface QuestState {
  id: QuestId;
  done: boolean;
}

/**
 * Three small goals for today, easiest first (like Duolingo quests): one right
 * answer, one hand or body move, then finish the session.
 */
export function dailyQuests(
  attempts: readonly AttemptRecord[],
  sessions: readonly SessionRecord[],
  now: Date,
): QuestState[] {
  const todayKey = localDateKey(now);
  const todayAttempts = attempts.filter(
    (a) => localDateKey(new Date(a.completedAt)) === todayKey,
  );
  const doneToday = sessions.some(
    (s) => s.completedAt && localDateKey(new Date(s.completedAt)) === todayKey,
  );
  return [
    { id: 'warmStart', done: todayAttempts.some((a) => a.accuracy > 0) },
    { id: 'bodyMove', done: todayAttempts.some((a) => a.domain === 'motor') },
    { id: 'dailySession', done: doneToday },
  ];
}

/** Full days since the last finished session, or null when there is none yet. */
export function daysAway(sessions: readonly SessionRecord[], now: Date): number | null {
  const stamps = sessions
    .filter((s) => s.completedAt)
    .map((s) => Date.parse(s.completedAt as string))
    .filter((t) => Number.isFinite(t));
  if (stamps.length === 0) return null;
  const last = startOfLocalDay(new Date(Math.max(...stamps)));
  const today = startOfLocalDay(now);
  return Math.max(0, Math.round((today.getTime() - last.getTime()) / 86_400_000));
}
