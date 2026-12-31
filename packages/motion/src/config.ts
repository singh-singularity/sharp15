import type { HandPose } from '@sharp15/core';

export interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

export type FingerName = keyof FingerStates;

export const FINGER_ORDER: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/**
 * Template for a hand pose. Finger entries that are left out are not checked.
 * `pinch` says whether the thumb–index gap must be small ('must'), must not be
 * small ('must-not'), or is ignored ('any').
 */
export interface PoseTemplate {
  fingers: Partial<FingerStates>;
  pinch: 'must' | 'must-not' | 'any';
  /** How many checked fingers may differ in count from the template (default 0). */
  countTolerance?: number;
}

/** All camera-referee thresholds live in this one file so they can be tuned. */
export interface MotionConfig {
  /** Minimum pose confidence to count as a match (0.6 in the brief). */
  minConfidence: number;
  /** Allowed angle error for template matching, in degrees (±15 in the brief). */
  angleToleranceDeg: number;
  /** The pose must be held this long before it counts (0.8 s in the brief). */
  holdSeconds: number;
  /** Sit-to-stand: at or below this hip-to-knee ratio the player is seated. */
  sitMaxRatio: number;
  /** Sit-to-stand: at or above this hip-to-knee ratio the player is standing. */
  standMinRatio: number;
  /** Seated or standing posture must hold this long before it counts. */
  standHoldSeconds: number;
  /** Thumb tip to index tip distance, as a share of palm length (< 0.25). */
  pinchGapPalmRatio: number;
  /** A finger is "extended" when its PIP angle is at least this many degrees. */
  extendedMinDeg: number;
  /** The thumb is "extended" at a lower angle than the other fingers. */
  thumbExtendedMinDeg: number;
  /** Maximum normalised DTW distance for a matching movement sequence. */
  dtwMaxDistance: number;
  /** Number of frames used for the moving fps average. */
  fpsWindow: number;
  /** Camera capture target. */
  targetFps: number;
  /** Below this fps the UI shows a "camera is slow" hint. */
  minFps: number;
  templates: Record<HandPose, PoseTemplate>;
}

export const MOTION_CONFIG: MotionConfig = {
  minConfidence: 0.6,
  angleToleranceDeg: 15,
  holdSeconds: 0.8,
  sitMaxRatio: 0.35,
  standMinRatio: 0.7,
  standHoldSeconds: 0.4,
  pinchGapPalmRatio: 0.25,
  extendedMinDeg: 155,
  thumbExtendedMinDeg: 135,
  dtwMaxDistance: 0.35,
  fpsWindow: 30,
  targetFps: 30,
  minFps: 20,
  templates: {
    open: {
      fingers: { thumb: true, index: true, middle: true, ring: true, pinky: true },
      pinch: 'must-not',
      // One slightly bent finger is still an open palm.
      countTolerance: 1,
    },
    fist: {
      fingers: { thumb: false, index: false, middle: false, ring: false, pinky: false },
      pinch: 'must-not',
    },
    pinch: {
      fingers: { middle: true, ring: true, pinky: true },
      pinch: 'must',
    },
    point: {
      fingers: { index: true, middle: false, ring: false, pinky: false },
      pinch: 'any',
    },
    peace: {
      fingers: { index: true, middle: true, ring: false, pinky: false },
      pinch: 'any',
    },
  },
};

/** MediaPipe Hand Landmarker bone connections (21 landmarks). */
export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [5, 9],
  [9, 13],
  [13, 17],
];

/** Landmark index groups per finger (mcp, pip, tip). */
export const FINGER_LANDMARKS: Record<FingerName, readonly [number, number, number]> = {
  thumb: [2, 3, 4],
  index: [5, 6, 8],
  middle: [9, 10, 12],
  ring: [13, 14, 16],
  pinky: [17, 18, 20],
};
