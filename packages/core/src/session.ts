import { levelCheck, makeDailyMix, recommendPicks } from './games/dailyMix';
import { localDateKey } from './history';
import { createRng } from './rng';
import type { AttemptRecord, Rng, SessionPlan, SessionStep } from './types';

export interface SessionPlanInput {
  now?: Date;
  rng?: Rng;
  id?: string;
  /** Saved attempts. With none yet, the first session is the level check. */
  attempts?: readonly AttemptRecord[];
}

/**
 * Session shape: one mixed game that covers all skill areas, then a spoken
 * recap. A player with no saved attempts first gets the level check (five
 * questions per thinking skill area) to find their own level.
 *
 * For a returning player the recommender reads the attempts from before today
 * and picks the games that need practice most for each skill area and vector.
 */
export function buildSessionPlan(input: SessionPlanInput = {}): SessionPlan {
  const now = input.now ?? new Date();
  const rng = input.rng ?? createRng(`${now.toISOString()}-${Math.floor(Math.random() * 1e9)}`);
  const attempts = input.attempts ?? [];
  const returning = attempts.length > 0;
  let steps: SessionStep[];
  if (returning) {
    // A new rotation of games and camera rounds for each daily session.
    const variant = rng.int(0, 9999);
    // This is the plan for today: use earlier days only, so today's own play
    // does not change today's session. Before the first finished day, use all.
    const todayKey = localDateKey(now);
    const prior = attempts.filter(
      (a) => localDateKey(new Date(a.completedAt)) < todayKey,
    );
    const picks = recommendPicks(prior.length > 0 ? prior : attempts, now, variant);
    const game = makeDailyMix(variant, picks);
    steps = [
      { kind: 'game', gameId: game.id, domain: null, rounds: game.rounds, variant, picks },
      { kind: 'recap', gameId: '', domain: null, rounds: 0 },
    ];
  } else {
    steps = [
      { kind: 'game', gameId: levelCheck.id, domain: null, rounds: levelCheck.rounds },
      { kind: 'recap', gameId: '', domain: null, rounds: 0 },
    ];
  }
  const id = input.id ?? `s-${now.getTime()}-${Math.floor(rng.next() * 1e6)}`;
  return { id, createdAt: now.toISOString(), steps };
}
