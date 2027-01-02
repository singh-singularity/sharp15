import { eventDurationS, presetFor, trialEvents, round3, mean } from '../scoring';
import { loc } from '../types';
import type { GameDefinition, Localized } from '../types';

export interface OrderRound {
  kind: 'order';
  /** Grid side: 2 (2×2) or 3 (3×3). */
  size: 2 | 3;
  /** Numbers in each cell, row by row. 0 is an empty cell. */
  cells: number[];
  /** Highest number to tap, from 1 to count. */
  count: number;
  prompt: Localized;
}

function orderShape(level: number): { size: 2 | 3; count: number } {
  if (level <= 6) return { size: 2, count: 4 };
  if (level <= 13) return { size: 3, count: 6 };
  return { size: 3, count: 9 };
}

/**
 * Tap in Order: a hand-eye scanning game. Numbers sit in a shuffled grid.
 * Tap 1, then 2, then 3, and so on as fast and as carefully as you can.
 * One wrong tap ends the round. The grid grows with the level: 2×2,
 * then 3×3 with six numbers, then a full 3×3 board.
 */
export const tapInOrder: GameDefinition<OrderRound> = {
  id: 'tap-in-order',
  domain: 'attention',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 6,
  fastMs: 20000,
  title: loc('Tap in Order', 'क्रम से दबाइए'),
  instructions: loc(
    'Numbers are mixed up in a grid. Tap them in order: 1, then 2, then 3, and so on. Tap as fast as you can without a mistake. A wrong tap ends the round.',
    'ग्रिड में संख्याएँ उलटी-पुलटी हैं। उन्हें क्रम से दबाइए: पहले 1, फिर 2, फिर 3, और ऐसे ही आगे। बिना गलती के जितनी जल्दी हो सके दबाइए। एक गलत दबाव से दौर खत्म हो जाता है।',
  ),
  createRound(level, rng) {
    const { size, count } = orderShape(level);
    const slots = Array.from({ length: size * size }, (_, i) => i);
    const picked = rng.sample(slots, count);
    const cells = Array.from({ length: size * size }, () => 0);
    const numbers = rng.shuffle(Array.from({ length: count }, (_, i) => i + 1));
    picked.forEach((slot, i) => {
      cells[slot] = numbers[i]!;
    });
    // Never start with 1 already in the top-left corner every time.
    return {
      kind: 'order',
      size,
      cells,
      count,
      prompt: loc(
        'Tap the numbers in order: 1, 2, 3…',
        'संख्याओं को क्रम से दबाइए: 1, 2, 3…',
      ),
    };
  },
  score(events, meta) {
    const trials = trialEvents(events);
    const correct = trials.filter((e) => e.correct === true).length;
    const rts = trials
      .filter((e) => e.correct === true && typeof e.reactionMs === 'number')
      .map((e) => e.reactionMs as number);
    const levels = trials.map((e) => Number(e.extra?.count ?? 0)).filter((n) => n > 0);
    return {
      accuracy: trials.length === 0 ? 0 : correct / trials.length,
      reactionMs: rts.length === 0 ? 0 : round3(mean(rts)),
      level: meta.level,
      durationS: eventDurationS(events),
      extra: {
        preset: presetFor(meta.level),
        trials: trials.length,
        correct,
        largestGrid: levels.length ? Math.max(...levels) : 0,
      },
    };
  },
};
