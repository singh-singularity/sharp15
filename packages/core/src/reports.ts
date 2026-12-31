import { aggregateByDomain, compositeScore, filterByRange, localDateKey } from './history';
import type { AttemptRecord, Localized, SessionRecord } from './types';

export interface WeeklyReport {
  weekStart: string;
  weekEnd: string;
  daysUsed: number;
  sessionsCompleted: number;
  composite: number;
  domains: ReturnType<typeof aggregateByDomain>;
  summary: Localized;
  /** Plain-text summary for WhatsApp. It contains no name and no health claims. */
  shareText: string;
}

export function buildWeeklyReport(
  sessions: readonly SessionRecord[],
  attempts: readonly AttemptRecord[],
  now: Date,
): WeeklyReport {
  const end = new Date(now);
  const start = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const weekSessions = filterByRange(
    sessions.map((s) => ({ ...s, completedAt: s.completedAt ?? s.startedAt })),
    '7d',
    now,
  ).filter((s) => s.completedAt !== null && s.completedAt !== undefined);
  const days = new Set(weekSessions.map((s) => localDateKey(new Date(s.completedAt as string))));
  const weekAttempts = filterByRange(attempts, '7d', now);
  const domains = aggregateByDomain(weekAttempts, '7d', now);
  const composite = compositeScore(domains);
  const weekStart = localDateKey(start);
  const weekEnd = localDateKey(end);
  const summary: Localized = {
    en: `This week: ${days.size} of 7 days used, ${weekSessions.length} sessions finished. Average score ${composite} out of 100 across ${domains.length} skill areas.`,
    hi: `इस हफ़्ते: 7 में से ${days.size} दिन खेला, ${weekSessions.length} सत्र पूरे हुए। ${domains.length} कौशल क्षेत्रों में औसत अंक 100 में से ${composite}।`,
  };
  const shareText = [
    'Sharp15 weekly update',
    `Days used: ${days.size}/7`,
    `Sessions finished: ${weekSessions.length}`,
    `Average score: ${composite}/100`,
    ...domains.map((d) => `${d.domain}: ${d.score}/100`),
    'Sharp15 is a brain-fitness activity. It does not prevent, treat or diagnose any condition.',
  ].join('\n');
  return {
    weekStart,
    weekEnd,
    daysUsed: days.size,
    sessionsCompleted: weekSessions.length,
    composite,
    domains,
    summary,
    shareText,
  };
}
