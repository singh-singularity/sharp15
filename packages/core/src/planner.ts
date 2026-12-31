import type { AttemptRecord, Domain, GameDefinition, Rng } from './types';

export const PLANNER_WINDOW_HOURS = 48;

/** Last play time per domain inside the window. */
export function recentlyPlayedDomains(
  attempts: readonly AttemptRecord[],
  now: Date,
  windowHours = PLANNER_WINDOW_HOURS,
): Set<Domain> {
  const cutoff = now.getTime() - windowHours * 3600 * 1000;
  const played = new Set<Domain>();
  for (const attempt of attempts) {
    const t = Date.parse(attempt.completedAt);
    if (Number.isFinite(t) && t >= cutoff && t <= now.getTime() + 60_000) played.add(attempt.domain);
  }
  return played;
}

function lastPlayedAt(attempts: readonly AttemptRecord[], domain: Domain): number {
  let last = -Infinity;
  for (const attempt of attempts) {
    if (attempt.domain !== domain) continue;
    const t = Date.parse(attempt.completedAt);
    if (Number.isFinite(t) && t > last) last = t;
  }
  return last;
}

/**
 * Pick `count` games from distinct domains. Domains played in the last 48h
 * are skipped. If too few fresh domains exist, the oldest-played domains fill in.
 */
export function pickGames(
  pool: readonly GameDefinition<any>[],
  recent: readonly AttemptRecord[],
  now: Date,
  rng: Rng,
  count = 3,
): GameDefinition<any>[] {
  if (pool.length === 0) return [];
  const fresh = recentlyPlayedDomains(recent, now);
  const jitter = new Map(pool.map((game) => [game.id, rng.next()]));
  const ordered = [...pool].sort((a, b) => {
    const aFresh = fresh.has(a.domain) ? 1 : 0;
    const bFresh = fresh.has(b.domain) ? 1 : 0;
    if (aFresh !== bFresh) return aFresh - bFresh;
    const aLast = lastPlayedAt(recent, a.domain);
    const bLast = lastPlayedAt(recent, b.domain);
    if (aLast !== bLast) return aLast - bLast;
    return (jitter.get(a.id) ?? 0) - (jitter.get(b.id) ?? 0);
  });

  const picked: GameDefinition<any>[] = [];
  const usedDomains = new Set<Domain>();
  for (const game of ordered) {
    if (picked.length >= count) break;
    if (usedDomains.has(game.domain)) continue;
    picked.push(game);
    usedDomains.add(game.domain);
  }
  return picked;
}
