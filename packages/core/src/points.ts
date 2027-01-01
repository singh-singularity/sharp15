/**
 * Small, gentle points. A right answer earns points; a miss never takes any
 * away. A fast right answer earns a small bonus.
 */
export const POINTS_PER_CORRECT = 10;
export const FAST_BONUS = 5;

export function questionPoints(input: { correct: boolean; fast?: boolean }): number {
  if (!input.correct) return 0;
  return POINTS_PER_CORRECT + (input.fast ? FAST_BONUS : 0);
}

/** 0–1 fill for the session energy bar: points earned out of the most possible. */
export function energyFraction(points: number, questions: number): number {
  if (questions <= 0) return 0;
  return Math.min(1, Math.max(0, points / (questions * POINTS_PER_CORRECT)));
}
