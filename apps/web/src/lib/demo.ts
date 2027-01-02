import {
  createRng,
  domainScoreOf,
  SLOT_GAMES,
  type AttemptRecord,
  type Domain,
  type SessionRecord,
} from '@sharp15/core';
import { uid } from './store';

/**
 * Demo week used by the caregiver dashboard when there is no real data yet.
 * It is labelled as sample data in the UI and can be removed with "Delete my data".
 */
export function buildDemoWeek(now = new Date()): { attempts: AttemptRecord[]; sessions: SessionRecord[] } {
  const rng = createRng('sharp15-demo');
  const attempts: AttemptRecord[] = [];
  const sessions: SessionRecord[] = [];
  const domainsPlan: Domain[][] = [
    ['memory', 'speed', 'logic'],
    ['pattern', 'attention', 'language'],
    ['spatial', 'hearing', 'memory'],
    ['speed', 'logic', 'pattern'],
    ['attention', 'language', 'spatial'],
    ['memory', 'speed', 'hearing'],
  ];
  // Two weeks: an earlier, weaker week and this week. The family view then
  // shows improvement, not only scores.
  for (let day = 13; day >= 0; day--) {
    if (day === 4 || day === 11) continue; // one rest day each week
    const date = new Date(now);
    date.setDate(date.getDate() - day);
    date.setHours(8, 30, 0, 0);
    // In the early morning, today's sample time would be in the future. Pull it back
    // so the sample week always counts a session for today.
    if (day === 0 && date.getTime() + 12 * 60_000 > now.getTime()) {
      date.setTime(now.getTime() - 30 * 60_000);
    }
    const progress = (13 - day) / 13;
    const step = { warmup: 0, games: 0, dual: 0 };
    const steps: SessionRecord['plan']['steps'] = [
      { kind: 'warmup', gameId: 'warm-up', domain: 'motor', rounds: 6 },
    ];
    const attemptIds: string[] = [];
    const domains = domainsPlan[day % domainsPlan.length] as Domain[];
    for (const domain of domains) {
      const game = rng.pick(SLOT_GAMES.filter((g) => g.domain === domain));
      const accuracy = Math.min(1, Math.max(0.35, 0.62 + progress * 0.22 + (rng.next() - 0.5) * 0.2));
      const level = Math.round(4 + progress * 4 + rng.next());
      const attempt: AttemptRecord = {
        id: uid('demo'),
        kind: 'game',
        gameId: game.id,
        domain,
        level,
        accuracy: Math.round(accuracy * 100) / 100,
        reactionMs: Math.round(900 - progress * 180),
        durationS: 60 + rng.int(0, 20),
        completedAt: new Date(date.getTime() + (step.games += 1) * 60_000).toISOString(),
        extra: { demo: true },
      };
      attempts.push(attempt);
      attemptIds.push(attempt.id);
      steps.push({ kind: 'game', gameId: game.id, domain, rounds: game.rounds });
    }
    const dual: AttemptRecord = {
      id: uid('demo'),
      kind: 'move',
      gameId: 'answer-with-fingers',
      domain: 'motor',
      level: Math.round(10 + progress * 3),
      accuracy: Math.round((0.7 + progress * 0.2) * 100) / 100,
      reactionMs: 1400,
      durationS: 150,
      completedAt: new Date(date.getTime() + 6 * 60_000).toISOString(),
      extra: { demo: true, dualTask: true },
    };
    attempts.push(dual);
    attemptIds.push(dual.id);
    steps.push({ kind: 'dual-task', gameId: 'answer-with-fingers', domain: 'motor', rounds: 6 });
    steps.push({ kind: 'recap', gameId: '', domain: null, rounds: 0 });
    sessions.push({
      id: uid('demo-s'),
      startedAt: date.toISOString(),
      completedAt: new Date(date.getTime() + 12 * 60_000).toISOString(),
      plan: { id: uid('demo-p'), createdAt: date.toISOString(), steps },
      attemptIds,
    });
    void step;
    void domainScoreOf;
  }
  return { attempts, sessions };
}
