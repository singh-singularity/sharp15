import {
  LEVEL_CHECK_START,
  buildSessionPlan,
  createRng,
  localDateKey,
  recommendedLevels,
  vectorSummary,
  type Domain,
  type SessionPlan,
} from '@sharp15/core';
import type { AppState } from './store';

/**
 * One plan per day: the seed is the date only, so Home and the session page
 * agree and the same day gives the same session, even after a replay.
 */
export function makeDailyPlan(state: AppState, now = new Date()): SessionPlan {
  return buildSessionPlan({
    now,
    rng: createRng(localDateKey(now)),
    attempts: state.attempts,
  });
}

/**
 * Starting level for each skill area from the recommender: last level, moved
 * by the accuracy of recent play (up one at 90%+, down one under 80%, down one
 * after 10+ days away). A skill area with no history starts easy.
 */
export function startingLevels(
  attempts: AppState['attempts'],
  fallback = 3,
  now = new Date(),
): Record<Domain, number> {
  // A skill area with no history yet starts near the player's overall level,
  // not at the easy beginner level, so one strong area lifts the whole session.
  const summary = vectorSummary(attempts, now);
  const nextLevels = Object.values(summary.tests).map((test) => test.nextLevel);
  const overall =
    nextLevels.length > 0
      ? Math.max(fallback, Math.round(nextLevels.reduce((a, b) => a + b, 0) / nextLevels.length))
      : fallback;
  return recommendedLevels(attempts, now, overall);
}

/** The level check starts every skill area in the middle; other games use history. */
export function startLevelsFor(
  gameId: string,
  attempts: AppState['attempts'],
  now = new Date(),
): number | Record<Domain, number> {
  if (gameId === 'level-check') return LEVEL_CHECK_START;
  return startingLevels(attempts, 3, now);
}
