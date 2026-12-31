import type { AttemptRecord, Domain, RangeKey, SessionRecord } from './types';

export const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: '1d', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'all', label: 'All time' },
];

export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfLocalDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function rangeStart(range: RangeKey, now: Date): Date | null {
  if (range === 'all') return null;
  if (range === '1d') return startOfLocalDay(now);
  const days = range === '7d' ? 7 : 30;
  return new Date(now.getTime() - days * 24 * 3600 * 1000);
}

export function filterByRange<T extends { completedAt?: string | null; startedAt?: string }>(
  items: readonly T[],
  range: RangeKey,
  now: Date,
): T[] {
  const start = rangeStart(range, now);
  if (!start) return [...items];
  return items.filter((item) => {
    const stamp = item.completedAt ?? item.startedAt;
    if (!stamp) return false;
    const t = Date.parse(stamp);
    return Number.isFinite(t) && t >= start.getTime() && t <= now.getTime() + 60_000;
  });
}

export interface DomainSummary {
  domain: Domain;
  plays: number;
  /** Mean accuracy, 0..1 */
  accuracy: number;
  /** Mean level */
  level: number;
  reactionMs: number;
  /** 0..100 */
  score: number;
}

/** 0..100 score for a domain: accuracy first, level as a small bonus. */
export function domainScoreOf(accuracy: number, level: number): number {
  const a = Math.min(1, Math.max(0, accuracy));
  const l = Math.min(20, Math.max(1, level)) / 20;
  return Math.round(100 * (0.85 * a + 0.15 * l));
}

export function aggregateByDomain(
  attempts: readonly AttemptRecord[],
  range: RangeKey,
  now: Date,
): DomainSummary[] {
  const byDomain = new Map<Domain, AttemptRecord[]>();
  for (const attempt of filterByRange(attempts, range, now)) {
    const list = byDomain.get(attempt.domain) ?? [];
    list.push(attempt);
    byDomain.set(attempt.domain, list);
  }
  const out: DomainSummary[] = [];
  for (const [domain, list] of byDomain) {
    const accuracy = list.reduce((s, a) => s + a.accuracy, 0) / list.length;
    const level = list.reduce((s, a) => s + a.level, 0) / list.length;
    const rts = list.filter((a) => a.reactionMs > 0).map((a) => a.reactionMs);
    out.push({
      domain,
      plays: list.length,
      accuracy: Math.round(accuracy * 1000) / 1000,
      level: Math.round(level * 100) / 100,
      reactionMs: rts.length ? Math.round((rts.reduce((s, v) => s + v, 0) / rts.length) * 10) / 10 : 0,
      score: domainScoreOf(accuracy, level),
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Composite = mean domain score over the domains that were played. */
export function compositeScore(summaries: readonly DomainSummary[]): number {
  if (summaries.length === 0) return 0;
  return Math.round(summaries.reduce((s, d) => s + d.score, 0) / summaries.length);
}

export interface DayPoint {
  date: string;
  /** 0..100 composite for the day, 0 when nothing was played. */
  score: number;
  plays: number;
}

export function dailySeries(
  attempts: readonly AttemptRecord[],
  range: RangeKey,
  now: Date,
): DayPoint[] {
  const start = rangeStart(range, now);
  const filtered = filterByRange(attempts, range, now);
  const byDay = new Map<string, AttemptRecord[]>();
  for (const attempt of filtered) {
    const key = localDateKey(new Date(attempt.completedAt));
    const list = byDay.get(key) ?? [];
    list.push(attempt);
    byDay.set(key, list);
  }
  const firstDay = start ?? (filtered.length ? new Date(filtered[0]!.completedAt) : now);
  const days = range === '1d' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 0;
  const points: DayPoint[] = [];
  if (days === 0) {
    for (const [date, list] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      points.push(dayPoint(date, list));
    }
    return points;
  }
  const cursor = startOfLocalDay(range === '1d' ? now : new Date(Math.min(firstDay.getTime(), now.getTime())));
  if (range === '1d') return [dayPoint(localDateKey(now), byDay.get(localDateKey(now)) ?? [])];
  for (let i = 0; i < days; i++) {
    const d = new Date(startOfLocalDay(now));
    d.setDate(d.getDate() - (days - 1 - i));
    cursor.setTime(d.getTime());
    const key = localDateKey(d);
    points.push(dayPoint(key, byDay.get(key) ?? []));
  }
  return points;
}

function dayPoint(date: string, list: readonly AttemptRecord[]): DayPoint {
  if (list.length === 0) return { date, score: 0, plays: 0 };
  const byDomain = new Map<Domain, { acc: number; level: number; n: number }>();
  for (const a of list) {
    const cur = byDomain.get(a.domain) ?? { acc: 0, level: 0, n: 0 };
    cur.acc += a.accuracy;
    cur.level += a.level;
    cur.n += 1;
    byDomain.set(a.domain, cur);
  }
  const scores = [...byDomain.values()].map((d) => domainScoreOf(d.acc / d.n, d.level / d.n));
  return {
    date,
    score: Math.round(scores.reduce((s, v) => s + v, 0) / scores.length),
    plays: list.length,
  };
}

/** Consecutive days with a completed session, ending today or yesterday. */
export function currentStreak(sessions: readonly SessionRecord[], now: Date): number {
  const done = new Set(
    sessions
      .filter((s) => s.completedAt)
      .map((s) => localDateKey(new Date(s.completedAt as string))),
  );
  const cursor = startOfLocalDay(now);
  if (!done.has(localDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (done.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Longest run of consecutive days with a completed session. */
export function bestStreak(sessions: readonly SessionRecord[]): number {
  const days = [
    ...new Set(
      sessions
        .filter((s) => s.completedAt)
        .map((s) => localDateKey(new Date(s.completedAt as string))),
    ),
  ].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of days) {
    const day = new Date(`${key}T00:00:00`);
    if (prev && Math.round((day.getTime() - prev.getTime()) / 86_400_000) === 1) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

export interface DomainImprovement {
  domain: Domain;
  /** Score out of 100 for the last 7 days. */
  thisWeek: number;
  /** Score out of 100 for the 7 days before that. */
  before: number;
  delta: number;
}

/**
 * The skill area that improved the most this week, compared with the week
 * before. An area needs at least one attempt in each week to count.
 */
export function mostImprovedDomain(
  attempts: readonly AttemptRecord[],
  now: Date,
): DomainImprovement | null {
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const twoWeeksAgo = now.getTime() - 14 * 86_400_000;
  const scoreOf = (list: readonly AttemptRecord[]): number =>
    domainScoreOf(
      list.reduce((s, a) => s + a.accuracy, 0) / list.length,
      list.reduce((s, a) => s + a.level, 0) / list.length,
    );
  const groups = new Map<Domain, { recent: AttemptRecord[]; before: AttemptRecord[] }>();
  for (const attempt of attempts) {
    const t = Date.parse(attempt.completedAt);
    if (!Number.isFinite(t) || t > now.getTime() + 60_000) continue;
    if (t < twoWeeksAgo) continue;
    const cur = groups.get(attempt.domain) ?? { recent: [], before: [] };
    if (t >= weekAgo) cur.recent.push(attempt);
    else cur.before.push(attempt);
    groups.set(attempt.domain, cur);
  }
  let best: DomainImprovement | null = null;
  for (const [domain, group] of groups) {
    if (group.recent.length === 0 || group.before.length === 0) continue;
    const thisWeek = scoreOf(group.recent);
    const before = scoreOf(group.before);
    const delta = thisWeek - before;
    if (delta > 0 && (!best || delta > best.delta)) {
      best = { domain, thisWeek, before, delta };
    }
  }
  return best;
}

/** Week index of the 4-week foundation block, then booster weeks every 3 months. */
export function rhythmInfo(accountCreatedAt: string, now: Date): {
  phase: 'foundation' | 'maintenance' | 'booster';
  week: number;
  nextBoosterInDays: number;
} {
  const created = startOfLocalDay(new Date(accountCreatedAt));
  const days = Math.max(0, Math.floor((startOfLocalDay(now).getTime() - created.getTime()) / 86_400_000));
  const week = Math.floor(days / 7) + 1;
  if (week <= 4) return { phase: 'foundation', week, nextBoosterInDays: 28 - days };
  const cycleStart = startOfLocalDay(created);
  cycleStart.setDate(cycleStart.getDate() + 28);
  const cycleDay = Math.floor((startOfLocalDay(now).getTime() - cycleStart.getTime()) / 86_400_000);
  const pos = ((cycleDay % 91) + 91) % 91;
  if (pos < 7) return { phase: 'booster', week, nextBoosterInDays: 0 };
  return { phase: 'maintenance', week, nextBoosterInDays: 91 - pos };
}
