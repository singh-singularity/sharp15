import type { HandPose } from '@sharp15/core';
import { MOTION_CONFIG, type FingerName, type MotionConfig } from './config';
import { fingerStates, isPinching } from './normalize';
import type { NormalizedHand } from './types';

export interface PoseMatch {
  pose: HandPose;
  matched: boolean;
  /** 0..1 */
  confidence: number;
  fingerMatches: number;
  fingerTotal: number;
  pinching: boolean;
}

/**
 * Compare one normalised hand with a pose template.
 * - Other poses: confidence = share of checked fingers in the right state,
 *   and the number of extended fingers must match the template (within the
 *   template's countTolerance), so "point" and "peace" never blur together.
 * - Pinch: the thumb–index gap decides. A small gap gives 0.6; matching
 *   middle/ring/pinky fingers add up to 0.4 more.
 */
export function matchPose(
  hand: NormalizedHand,
  pose: HandPose,
  config: MotionConfig = MOTION_CONFIG,
): PoseMatch {
  const template = config.templates[pose];
  const states = fingerStates(hand, config);
  const pinching = isPinching(hand, config);
  const names = Object.keys(template.fingers) as FingerName[];
  const fingerMatches = names.filter((name) => states[name] === template.fingers[name]).length;
  const frac = names.length === 0 ? 1 : fingerMatches / names.length;
  const expectedExtended = names.filter((name) => template.fingers[name] === true).length;
  const actualExtended = names.filter((name) => states[name]).length;
  const countOk = Math.abs(actualExtended - expectedExtended) <= (template.countTolerance ?? 0);

  let confidence: number;
  let matched: boolean;
  if (template.pinch === 'must') {
    confidence = pinching ? 0.6 + 0.4 * frac : 0;
    matched = confidence >= config.minConfidence;
  } else if (template.pinch === 'must-not') {
    confidence = pinching ? 0 : frac;
    matched = !pinching && countOk && confidence >= config.minConfidence;
  } else {
    confidence = frac;
    matched = countOk && confidence >= config.minConfidence;
  }
  const rounded = Math.round(confidence * 1000) / 1000;
  return {
    pose,
    matched,
    confidence: rounded,
    fingerMatches,
    fingerTotal: names.length,
    pinching,
  };
}

export function matchAllPoses(
  hand: NormalizedHand,
  config: MotionConfig = MOTION_CONFIG,
): PoseMatch[] {
  return (Object.keys(config.templates) as HandPose[]).map((pose) => matchPose(hand, pose, config));
}

/** Short correction messages for the camera referee. */
export type PoseHintCode =
  | 'show-hand'
  | 'hold'
  | 'spread-fingers'
  | 'close-fingers'
  | 'straighten-index'
  | 'straighten-two'
  | 'curl-other-fingers'
  | 'pinch-fingers';

/** Tells the player what to change when the hand shape is not right yet. */
export function poseHint(
  hand: NormalizedHand | null,
  pose: HandPose,
  config: MotionConfig = MOTION_CONFIG,
): PoseHintCode {
  if (!hand) return 'show-hand';
  if (matchPose(hand, pose, config).matched) return 'hold';
  const states = fingerStates(hand, config);
  switch (pose) {
    case 'open':
      return 'spread-fingers';
    case 'fist':
      return 'close-fingers';
    case 'pinch':
      return isPinching(hand, config) ? 'curl-other-fingers' : 'pinch-fingers';
    case 'point':
      return states.index ? 'curl-other-fingers' : 'straighten-index';
    case 'peace':
      return states.index && states.middle ? 'curl-other-fingers' : 'straighten-two';
  }
}
