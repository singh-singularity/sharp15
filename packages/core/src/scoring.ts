import type { GameEvent, Result } from './types';

export type PresetName = 'gentle' | 'steady' | 'stretch';

/** Three difficulty presets, by level band. */
export const LEVEL_PRESETS: Array<{ name: PresetName; from: number; to: number; label: string }> = [
  { name: 'gentle', from: 1, to: 6, label: 'Gentle' },
  { name: 'steady', from: 7, to: 13, label: 'Steady' },
  { name: 'stretch', from: 14, to: 20, label: 'Stretch' },
];

export function presetFor(level: number): PresetName {
  if (level <= 6) return 'gentle';
  if (level <= 13) return 'steady';
  return 'stretch';
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function trialEvents(events: readonly GameEvent[]): GameEvent[] {
  return events.filter((e) => e.type === 'trial');
}

export function eventDurationS(events: readonly GameEvent[]): number {
  if (events.length < 2) return 0;
  const times = events.map((e) => e.t);
  return round3((Math.max(...times) - Math.min(...times)) / 1000);
}

/**
 * Default scorer: accuracy = correct trials / trials, reactionMs = mean reaction
 * time of correct trials that report one.
 */
export function scoreTrials(
  events: readonly GameEvent[],
  level: number,
  extra?: Record<string, unknown>,
): Result {
  const trials = trialEvents(events);
  const correct = trials.filter((e) => e.correct === true).length;
  const rts = trials
    .filter((e) => e.correct === true && typeof e.reactionMs === 'number')
    .map((e) => e.reactionMs as number);
  return {
    accuracy: trials.length === 0 ? 0 : correct / trials.length,
    reactionMs: rts.length === 0 ? 0 : round3(mean(rts)),
    level,
    durationS: eventDurationS(events),
    extra: { ...(extra ?? {}), trials: trials.length, correct },
  };
}

/** A 0–100 score for one attempt: accuracy first, level as a small bonus. */
export function attemptScore(accuracy: number, level: number): number {
  return Math.round(100 * clamp(0.85 * accuracy + 0.15 * (clamp(level, 1, 20) / 20), 0, 1));
}

export function makeTrialEvent(
  correct: boolean,
  t: number,
  reactionMs?: number,
  extra?: Record<string, unknown>,
): GameEvent {
  return {
    type: 'trial',
    t,
    correct,
    ...(reactionMs === undefined ? {} : { reactionMs }),
    ...(extra ? { extra } : {}),
  };
}
