import { MOTION_CONFIG, type MotionConfig } from './config';
import { fingerStates, isPinching } from './normalize';
import type { NormalizedHand } from './types';

/** One frame of a movement sequence as a small feature vector. */
export type Feature = readonly number[];

/** Pose features: [thumb, index, middle, ring, pinky, pinching], each 0 or 1. */
export function poseFeature(hand: NormalizedHand, config: MotionConfig = MOTION_CONFIG): number[] {
  const s = fingerStates(hand, config);
  return [
    s.thumb ? 1 : 0,
    s.index ? 1 : 0,
    s.middle ? 1 : 0,
    s.ring ? 1 : 0,
    s.pinky ? 1 : 0,
    isPinching(hand, config) ? 1 : 0,
  ];
}

function pointDistance(a: Feature, b: Feature): number {
  const n = Math.max(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Dynamic Time Warping distance between two frame sequences, normalised by
 * (framesA + framesB) so that the result does not grow with sequence length.
 */
export function dtwDistance(a: readonly Feature[], b: readonly Feature[]): number {
  if (a.length === 0 || b.length === 0) return Number.POSITIVE_INFINITY;
  const n = a.length;
  const m = b.length;
  let prev = new Float64Array(m + 1).fill(Number.POSITIVE_INFINITY);
  let curr = new Float64Array(m + 1).fill(Number.POSITIVE_INFINITY);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    curr[0] = Number.POSITIVE_INFINITY;
    for (let j = 1; j <= m; j++) {
      const cost = pointDistance(a[i - 1]!, b[j - 1]!);
      const best = Math.min(prev[j]!, curr[j - 1]!, prev[j - 1]!);
      curr[j] = cost + best;
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[m]! / (n + m);
}

export interface SequenceMatch {
  distance: number;
  matched: boolean;
}

export function matchSequence(
  observed: readonly Feature[],
  template: readonly Feature[],
  config: MotionConfig = MOTION_CONFIG,
): SequenceMatch {
  const distance = Math.round(dtwDistance(observed, template) * 1000) / 1000;
  return { distance, matched: distance <= config.dtwMaxDistance };
}
