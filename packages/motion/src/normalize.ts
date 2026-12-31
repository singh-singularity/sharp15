import {
  FINGER_LANDMARKS,
  FINGER_ORDER,
  HAND_CONNECTIONS,
  MOTION_CONFIG,
  type FingerStates,
  type MotionConfig,
} from './config';
import type { BoneVector, Handedness, Landmark, NormalizedHand } from './types';

export const LANDMARK_COUNT = 21;

export function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

/** Palm length = wrist (0) → middle finger MCP (9). */
export function palmLength(landmarks: readonly Landmark[]): number {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  if (!wrist || !middleMcp) return 0;
  return distance(wrist, middleMcp);
}

/**
 * Wrist becomes the origin, distances are divided by palm length, and the
 * left hand is mirrored on x so both hands share one canonical frame.
 */
export function normalizeHand(
  landmarks: readonly Landmark[],
  handedness: Handedness,
): NormalizedHand | null {
  if (landmarks.length !== LANDMARK_COUNT) return null;
  const palm = palmLength(landmarks);
  if (!(palm > 1e-6)) return null;
  const wrist = landmarks[0]!;
  const mirror = handedness === 'Left' ? -1 : 1;
  const points: Landmark[] = landmarks.map((p) => ({
    x: (mirror * (p.x - wrist.x)) / palm,
    y: (p.y - wrist.y) / palm,
    z: ((p.z ?? 0) - (wrist.z ?? 0)) / palm,
  }));
  return { landmarks: points, handedness };
}

/** Angle a–b–c in degrees, between 0 and 180. */
export function jointAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z ?? 0) - (b.z ?? 0) };
  const n1 = Math.hypot(v1.x, v1.y, v1.z);
  const n2 = Math.hypot(v2.x, v2.y, v2.z);
  if (n1 < 1e-9 || n2 < 1e-9) return 0;
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y + v1.z * v2.z) / (n1 * n2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function boneVectors(landmarks: readonly Landmark[]): BoneVector[] {
  return HAND_CONNECTIONS.map(([from, to]) => {
    const a = landmarks[from]!;
    const b = landmarks[to]!;
    return { from, to, dx: b.x - a.x, dy: b.y - a.y, dz: (b.z ?? 0) - (a.z ?? 0) };
  });
}

/** Thumb tip (4) to index tip (8), in palm-length units. */
export function pinchGap(hand: NormalizedHand): number {
  return distance(hand.landmarks[4]!, hand.landmarks[8]!);
}

export function isPinching(hand: NormalizedHand, config: MotionConfig = MOTION_CONFIG): boolean {
  return pinchGap(hand) < config.pinchGapPalmRatio;
}

export type ThumbTarget = 'index' | 'middle' | 'ring' | 'pinky';

export const THUMB_ORDER: readonly ThumbTarget[] = ['index', 'middle', 'ring', 'pinky'];

const THUMB_TIPS: Record<ThumbTarget, number> = { index: 8, middle: 12, ring: 16, pinky: 20 };

/** Thumb tip (4) to another fingertip, in palm-length units. */
export function pinchGapTo(hand: NormalizedHand, finger: ThumbTarget): number {
  return distance(hand.landmarks[4]!, hand.landmarks[THUMB_TIPS[finger]]!);
}

/** PIP angle per finger decides extended vs curled. */
export function fingerStates(
  hand: NormalizedHand,
  config: MotionConfig = MOTION_CONFIG,
): FingerStates {
  const lm = hand.landmarks;
  const out = {} as FingerStates;
  for (const finger of FINGER_ORDER) {
    const [mcp, pip, tip] = FINGER_LANDMARKS[finger];
    const angle = jointAngle(lm[mcp]!, lm[pip]!, lm[tip]!);
    const min = finger === 'thumb' ? config.thumbExtendedMinDeg : config.extendedMinDeg;
    out[finger] = angle >= min;
  }
  return out;
}

/** Number of extended fingers on one normalised hand (0–5). */
export function countExtendedFingers(
  hand: NormalizedHand,
  config: MotionConfig = MOTION_CONFIG,
): number {
  const states = fingerStates(hand, config);
  return FINGER_ORDER.filter((finger) => states[finger]).length;
}

/** Number of extended fingers on one or two hands, capped at 10 (answers 0–10). */
export function countFingers(
  hands: readonly NormalizedHand[],
  config: MotionConfig = MOTION_CONFIG,
): number {
  return Math.min(
    10,
    hands.reduce((sum, hand) => sum + countExtendedFingers(hand, config), 0),
  );
}
