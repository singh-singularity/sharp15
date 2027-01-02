import { clamp } from './scoring';

export interface AdaptiveOptions {
  /** Correct answers in a row (without speed) needed to go up a level. */
  upStreak: number;
  /** Misses in a row needed to go down a level. */
  downStreak: number;
  /** How much a fast correct answer counts towards the up streak. */
  fastBonus: number;
  /** Levels added when the up streak is reached. Default 1. */
  upStep: number;
  /** Levels added at once for a single fast correct answer (optional). */
  fastStep?: number;
  /** Levels removed when the down streak is reached. Default 1. */
  downStep: number;
  min: number;
  max: number;
}

/**
 * Level guide used in Sharp15:
 * - 3 correct in a row moves up one level.
 * - A correct answer given quickly counts double, so two quick answers in a
 *   row move up a level.
 * - 2 misses in a row moves down one level.
 */
export const DEFAULT_ADAPTIVE: AdaptiveOptions = {
  upStreak: 3,
  downStreak: 2,
  fastBonus: 2,
  upStep: 1,
  downStep: 1,
  min: 1,
  max: 20,
};

export interface LadderState {
  level: number;
  streak: number;
  misses: number;
}

export interface AnswerPace {
  /** True when the answer came quickly for this game. */
  fast?: boolean;
}

/** Pure step: 3-up / 2-down, with a double step for fast correct answers. */
export function nextLevel(
  state: LadderState,
  correct: boolean,
  options = DEFAULT_ADAPTIVE,
  pace: AnswerPace = {},
): LadderState {
  if (correct) {
    if (pace.fast && options.fastStep && options.fastStep > 0) {
      return {
        level: clamp(state.level + options.fastStep, options.min, options.max),
        streak: 0,
        misses: 0,
      };
    }
    const streak = state.streak + (pace.fast ? options.fastBonus : 1);
    if (streak >= options.upStreak) {
      return {
        level: clamp(state.level + options.upStep, options.min, options.max),
        streak: 0,
        misses: 0,
      };
    }
    return { level: state.level, streak, misses: 0 };
  }
  const misses = state.misses + 1;
  if (misses >= options.downStreak) {
    return {
      level: clamp(state.level - options.downStep, options.min, options.max),
      streak: 0,
      misses: 0,
    };
  }
  return { level: state.level, streak: 0, misses };
}

/** Mutable wrapper used by the session runner. */
export class AdaptiveLadder {
  level: number;
  private streak = 0;
  private misses = 0;
  private readonly options: AdaptiveOptions;

  constructor(start = 4, options: Partial<AdaptiveOptions> = {}) {
    this.options = { ...DEFAULT_ADAPTIVE, ...options };
    this.level = clamp(start, this.options.min, this.options.max);
  }

  get correctStreak(): number {
    return this.streak;
  }

  get missStreak(): number {
    return this.misses;
  }

  record(correct: boolean, pace: AnswerPace = {}): number {
    const next = nextLevel(
      { level: this.level, streak: this.streak, misses: this.misses },
      correct,
      this.options,
      pace,
    );
    this.level = next.level;
    this.streak = next.streak;
    this.misses = next.misses;
    return this.level;
  }
}

/**
 * One adaptive ladder per skill area, for mixed sessions. A result in one
 * skill area only changes that area's level; other areas keep their own level.
 */
export class SkillLadders {
  private readonly ladders = new Map<string, AdaptiveLadder>();
  private readonly starts: Readonly<Record<string, number>>;
  private readonly fallback: number;
  private readonly options: Partial<AdaptiveOptions>;

  constructor(
    startLevels: number | Readonly<Record<string, number>>,
    fallback = 4,
    options: Partial<AdaptiveOptions> = {},
  ) {
    this.options = options;
    if (typeof startLevels === 'number') {
      this.starts = {};
      this.fallback = startLevels;
    } else {
      this.starts = startLevels;
      this.fallback = fallback;
    }
  }

  /** Current level for a skill area, creating its ladder at the start level if needed. */
  levelFor(area: string): number {
    let ladder = this.ladders.get(area);
    if (!ladder) {
      ladder = new AdaptiveLadder(this.starts[area] ?? this.fallback, this.options);
      this.ladders.set(area, ladder);
    }
    return ladder.level;
  }

  /** Record one answer in a skill area and return that area's new level. */
  record(area: string, correct: boolean, pace: AnswerPace = {}): number {
    this.levelFor(area);
    return this.ladders.get(area)!.record(correct, pace);
  }

  /** Final level of every skill area that has been started. */
  levels(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [area, ladder] of this.ladders) out[area] = ladder.level;
    return out;
  }
}
