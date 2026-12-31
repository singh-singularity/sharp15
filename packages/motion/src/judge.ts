import type { HandPose } from '@sharp15/core';
import { MOTION_CONFIG, type MotionConfig } from './config';
import { THUMB_ORDER, pinchGapTo, type ThumbTarget } from './normalize';
import { matchPose } from './poses';
import type { Landmark, NormalizedHand } from './types';

export interface JudgeUpdate {
  pose: HandPose;
  /** The current frame matches the template (before the hold timer). */
  matched: boolean;
  confidence: number;
  /** The hold timer is running. */
  holding: boolean;
  holdMs: number;
  /** 0..1 hold progress (green ring fills with this). */
  progress: number;
  done: boolean;
}

/**
 * Hold timer for one pose. The pose must match every frame for `holdSeconds`
 * with confidence ≥ `minConfidence`. A miss or a missing hand resets the timer.
 */
export class PoseJudge {
  readonly pose: HandPose;
  private readonly config: MotionConfig;
  private holdStart: number | null = null;
  private finished = false;
  private last: JudgeUpdate;

  constructor(pose: HandPose, config: MotionConfig = MOTION_CONFIG) {
    this.pose = pose;
    this.config = config;
    this.last = {
      pose,
      matched: false,
      confidence: 0,
      holding: false,
      holdMs: 0,
      progress: 0,
      done: false,
    };
  }

  get done(): boolean {
    return this.finished;
  }

  reset(): void {
    this.holdStart = null;
    this.finished = false;
    this.last = { ...this.last, matched: false, holding: false, holdMs: 0, progress: 0, done: false };
  }

  update(hand: NormalizedHand | null, timestampMs: number): JudgeUpdate {
    const requiredMs = this.config.holdSeconds * 1000;
    if (this.finished) return { ...this.last, done: true };

    const match = hand ? matchPose(hand, this.pose, this.config) : null;
    const ok = match !== null && match.matched;

    if (ok) {
      if (this.holdStart === null) this.holdStart = timestampMs;
    } else {
      this.holdStart = null;
    }

    const holdMs = this.holdStart === null ? 0 : Math.max(0, timestampMs - this.holdStart);
    const done = ok && holdMs >= requiredMs;
    if (done) this.finished = true;

    this.last = {
      pose: this.pose,
      matched: match?.matched ?? false,
      confidence: match?.confidence ?? 0,
      holding: ok,
      holdMs,
      progress: requiredMs > 0 ? Math.min(1, holdMs / requiredMs) : 1,
      done,
    };
    return this.last;
  }
}

export interface SwitchStepPose {
  a: HandPose;
  b: HandPose;
}

export interface SwitchUpdate {
  /** Zero-based index of the step being held. */
  step: number;
  total: number;
  /** Both hands show the two shapes (in either order). */
  matched: boolean;
  /** 0..1 hold progress on the current step. */
  progress: number;
  done: boolean;
}

/**
 * Two-hand sequence judge (for example rabbit and gun). Each step needs the
 * left hand on pose A and the right hand on pose B. The pair must be held for
 * `holdSeconds` before the judge moves to the next step. The next step swaps
 * the poses, so the hands must really swap.
 */
export class SwitchJudge {
  readonly steps: readonly SwitchStepPose[];
  private readonly config: MotionConfig;
  private stepIndex = 0;
  private holdStart: number | null = null;
  private finished = false;
  private last: SwitchUpdate;

  constructor(steps: readonly SwitchStepPose[], config: MotionConfig = MOTION_CONFIG) {
    this.steps = steps;
    this.config = config;
    this.last = { step: 0, total: steps.length, matched: false, progress: 0, done: false };
  }

  get done(): boolean {
    return this.finished;
  }

  update(hands: readonly NormalizedHand[], timestampMs: number): SwitchUpdate {
    if (this.finished || this.steps.length === 0) {
      return { ...this.last, done: true, progress: 1 };
    }
    const requiredMs = this.config.holdSeconds * 1000;
    const step = this.steps[Math.min(this.stepIndex, this.steps.length - 1)]!;
    const left = hands.find((h) => h.handedness === 'Left');
    const right = hands.find((h) => h.handedness === 'Right');
    const matched =
      left !== undefined &&
      right !== undefined &&
      matchPose(left, step.a, this.config).matched &&
      matchPose(right, step.b, this.config).matched;
    if (matched) {
      if (this.holdStart === null) this.holdStart = timestampMs;
    } else {
      this.holdStart = null;
    }
    const holdMs = this.holdStart === null ? 0 : Math.max(0, timestampMs - this.holdStart);
    let progress = requiredMs > 0 ? Math.min(1, holdMs / requiredMs) : 1;
    if (matched && holdMs >= requiredMs) {
      this.holdStart = null;
      if (this.stepIndex >= this.steps.length - 1) {
        this.finished = true;
        progress = 1;
      } else {
        this.stepIndex += 1;
        progress = 0;
      }
    }
    this.last = {
      step: this.stepIndex,
      total: this.steps.length,
      matched,
      progress: this.finished ? 1 : progress,
      done: this.finished,
    };
    return this.last;
  }
}

/**
 * Counts hand raises from the wrist position in the camera image (y grows
 * downward). The hand starts low; a raise of `upDelta` of the frame height
 * counts as up, and coming back down counts one repetition.
 */
export class ArmRaiseCounter {
  reps = 0;
  private baseline: number | null = null;
  private up = false;
  private readonly target: number;
  private readonly upDelta: number;
  private readonly downDelta: number;

  constructor(target: number, upDelta = 0.08, downDelta = 0.03) {
    this.target = Math.max(1, target);
    this.upDelta = upDelta;
    this.downDelta = downDelta;
  }

  get raised(): boolean {
    return this.up;
  }

  update(wristY: number | null): {
    reps: number;
    raised: boolean;
    progress: number;
    done: boolean;
    hint: 'show-hand' | 'raise-hand' | 'lower-hand';
  } {
    if (wristY !== null) {
      if (this.baseline === null) {
        this.baseline = wristY;
      } else if (!this.up) {
        // Follow the resting hand slowly, so a slow drift does not look like a raise.
        this.baseline = this.baseline * 0.92 + wristY * 0.08;
        if (wristY < this.baseline - this.upDelta) this.up = true;
      } else if (wristY > this.baseline - this.downDelta) {
        this.up = false;
        this.reps += 1;
      }
    }
    return {
      reps: this.reps,
      raised: this.up,
      progress: Math.min(1, this.reps / this.target),
      done: this.reps >= this.target,
      hint: wristY === null ? 'show-hand' : this.up ? 'lower-hand' : 'raise-hand',
    };
  }
}

/** Moving average frames-per-second for the camera loop. */
export class FpsMeter {
  private readonly times: number[] = [];
  private readonly window: number;

  constructor(window: number = MOTION_CONFIG.fpsWindow) {
    this.window = Math.max(2, window);
  }

  tick(nowMs: number): number {
    this.times.push(nowMs);
    while (this.times.length > this.window) this.times.shift();
    if (this.times.length < 2) return 0;
    const span = this.times[this.times.length - 1]! - this.times[0]!;
    if (span <= 0) return 0;
    return Math.round(((this.times.length - 1) / span) * 1000 * 10) / 10;
  }

  get fps(): number {
    if (this.times.length < 2) return 0;
    const span = this.times[this.times.length - 1]! - this.times[0]!;
    return span > 0 ? Math.round(((this.times.length - 1) / span) * 1000 * 10) / 10 : 0;
  }

  reset(): void {
    this.times.length = 0;
  }
}

/** Moving average for sequence detection: the last N pose features. */
export function sequenceAgreement(
  observed: readonly (readonly number[])[],
  template: readonly (readonly number[])[],
): number {
  if (observed.length === 0 || template.length === 0) return 0;
  const n = Math.min(observed.length, template.length);
  let agreed = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < template[i]!.length; k++) {
      total += 1;
      if ((observed[i]![k] ?? 0) === template[i]![k]) agreed += 1;
    }
  }
  return total === 0 ? 0 : agreed / total;
}

export interface TracePoint {
  x: number;
  y: number;
}

export type TraceHint = 'show-hand' | 'start' | 'next';

export interface TraceUpdate {
  /** Index of the next waypoint to touch. */
  step: number;
  total: number;
  /** 0..1 share of waypoints reached. */
  progress: number;
  matched: boolean;
  done: boolean;
  hint: TraceHint;
}

/**
 * Shape tracing: the fingertip must touch each waypoint in order. Touching a
 * later waypoint early does not count, so the finger really follows the path.
 */
export class TraceJudge {
  readonly points: readonly TracePoint[];
  private readonly tolerance: number;
  private index = 0;
  private finished = false;

  constructor(points: readonly TracePoint[], tolerance = 0.09) {
    this.points = points;
    this.tolerance = tolerance;
  }

  get step(): number {
    return this.index;
  }

  get done(): boolean {
    return this.finished;
  }

  update(finger: TracePoint | null, _timestampMs: number): TraceUpdate {
    const total = this.points.length;
    if (this.finished || total === 0) {
      return { step: total, total, progress: 1, matched: true, done: true, hint: 'next' };
    }
    let matched = false;
    if (finger) {
      const target = this.points[this.index]!;
      matched = Math.hypot(finger.x - target.x, finger.y - target.y) <= this.tolerance;
      if (matched) {
        this.index += 1;
        if (this.index >= total) {
          this.finished = true;
          return { step: total, total, progress: 1, matched: true, done: true, hint: 'next' };
        }
      }
    }
    return {
      step: this.index,
      total,
      progress: this.index / total,
      matched,
      done: false,
      hint: !finger ? 'show-hand' : this.index === 0 ? 'start' : 'next',
    };
  }
}

export type ThumbHint = 'show-hand' | 'let-go' | 'touch' | 'hold';

export interface ThumbUpdate {
  target: ThumbTarget;
  step: number;
  total: number;
  progress: number;
  matched: boolean;
  done: boolean;
  hint: ThumbHint;
}

/**
 * Thumb-to-finger order: the player touches thumb to each finger in order.
 * Each touch must be held, and the hand must open before the next finger counts.
 */
export class ThumbSequenceJudge {
  readonly targets: readonly ThumbTarget[];
  private readonly config: MotionConfig;
  private index = 0;
  private armed = true;
  private holdStart: number | null = null;
  private finished = false;

  constructor(targets: readonly ThumbTarget[] = THUMB_ORDER, config: MotionConfig = MOTION_CONFIG) {
    this.targets = targets.length > 0 ? targets : THUMB_ORDER;
    this.config = config;
  }

  get done(): boolean {
    return this.finished;
  }

  private get needMs(): number {
    return Math.max(0.25, this.config.holdSeconds * 0.5) * 1000;
  }

  update(hand: NormalizedHand | null, timestampMs: number): ThumbUpdate {
    const total = this.targets.length;
    const lastTarget = this.targets[total - 1]!;
    if (this.finished) {
      return { target: lastTarget, step: total, total, progress: 1, matched: true, done: true, hint: 'hold' };
    }
    const target = this.targets[this.index]!;
    if (!hand) {
      this.holdStart = null;
      return { target, step: this.index, total, progress: this.index / total, matched: false, done: false, hint: 'show-hand' };
    }

    const pinched = new Map(this.targets.map((finger) => [finger, pinchGapTo(hand, finger) < this.config.pinchGapPalmRatio]));
    const anyPinched = this.targets.some((finger) => pinched.get(finger));
    let hint: ThumbHint = 'touch';

    if (!this.armed) {
      // Wait for the hand to open before taking the next finger.
      this.holdStart = null;
      if (anyPinched) {
        hint = 'let-go';
      } else {
        this.armed = true;
      }
    } else if (pinched.get(target)) {
      if (this.holdStart === null) this.holdStart = timestampMs;
      const held = Math.max(0, timestampMs - this.holdStart);
      const frac = Math.min(1, held / this.needMs);
      if (frac >= 1) {
        this.index += 1;
        this.holdStart = null;
        if (this.index >= total) {
          this.finished = true;
          return { target: lastTarget, step: total, total, progress: 1, matched: true, done: true, hint: 'hold' };
        }
        this.armed = false;
        const nextTarget = this.targets[this.index]!;
        return { target: nextTarget, step: this.index, total, progress: this.index / total, matched: true, done: false, hint: 'let-go' };
      }
      return { target, step: this.index, total, progress: (this.index + frac) / total, matched: true, done: false, hint: 'hold' };
    } else {
      this.holdStart = null;
      hint = anyPinched ? 'let-go' : 'touch';
    }

    return { target, step: this.index, total, progress: this.index / total, matched: false, done: false, hint };
  }
}

export type SitStandHint = 'show-body' | 'sit-first' | 'stand-up' | 'sit-down';

export interface SitStandUpdate {
  reps: number;
  target: number;
  progress: number;
  done: boolean;
  hint: SitStandHint;
  ratio: number | null;
}

const SHOULDERS = [11, 12] as const;
const HIPS = [23, 24] as const;
const KNEES = [25, 26] as const;
const MIN_VISIBILITY = 0.5;

/**
 * Posture measure: (knee height - hip height) / torso length, in image
 * coordinates. It is near 0 when seated (hips and knees at the same height)
 * and near 1 when standing (knees well below hips). Null if the body is not clear.
 */
export function sitStandRatio(landmarks: readonly Landmark[] | null): number | null {
  if (!landmarks || landmarks.length < 27) return null;
  for (const index of [...SHOULDERS, ...HIPS, ...KNEES]) {
    const p = landmarks[index];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    if (p.visibility !== undefined && p.visibility < MIN_VISIBILITY) return null;
  }
  const avgY = (a: number, b: number) => (landmarks[a]!.y + landmarks[b]!.y) / 2;
  const torso = Math.abs(avgY(...HIPS) - avgY(...SHOULDERS));
  if (torso < 0.04) return null;
  return (avgY(...KNEES) - avgY(...HIPS)) / torso;
}

/**
 * Sit-to-stand counter. The player starts seated, stands up, then sits down;
 * each posture must hold for `standHoldSeconds`. The round ends after `target`
 * full stand-and-sit repetitions.
 */
export class SitStandJudge {
  readonly target: number;
  private readonly config: MotionConfig;
  private reps = 0;
  private state: 'unknown' | 'seated' | 'standing' = 'unknown';
  private holdStart: number | null = null;
  private finished = false;

  constructor(target = 2, config: MotionConfig = MOTION_CONFIG) {
    this.target = Math.max(1, target);
    this.config = config;
  }

  get done(): boolean {
    return this.finished;
  }

  private hold(ok: boolean, timestampMs: number): number {
    if (!ok) {
      this.holdStart = null;
      return 0;
    }
    if (this.holdStart === null) this.holdStart = timestampMs;
    return Math.max(0, timestampMs - this.holdStart);
  }

  update(pose: readonly Landmark[] | null, timestampMs: number): SitStandUpdate {
    const ratio = sitStandRatio(pose);
    const base = { reps: this.reps, target: this.target, ratio };
    if (this.finished) {
      return { ...base, reps: this.target, progress: 1, done: true, hint: 'sit-down' };
    }
    if (ratio === null) {
      this.holdStart = null;
      return { ...base, progress: this.reps / this.target, done: false, hint: 'show-body' };
    }
    const needMs = this.config.standHoldSeconds * 1000;
    let hint: SitStandHint;

    if (this.state === 'unknown') {
      if (this.hold(ratio <= this.config.sitMaxRatio, timestampMs) >= needMs) {
        this.state = 'seated';
        this.holdStart = null;
        hint = 'stand-up';
      } else {
        hint = 'sit-first';
      }
    } else if (this.state === 'seated') {
      if (this.hold(ratio >= this.config.standMinRatio, timestampMs) >= needMs) {
        this.state = 'standing';
        this.holdStart = null;
        hint = 'sit-down';
      } else {
        hint = 'stand-up';
      }
    } else if (this.hold(ratio <= this.config.sitMaxRatio, timestampMs) >= needMs) {
      this.reps += 1;
      this.holdStart = null;
      if (this.reps >= this.target) {
        this.finished = true;
        return { reps: this.reps, target: this.target, ratio, progress: 1, done: true, hint: 'sit-down' };
      }
      this.state = 'seated';
      hint = 'stand-up';
    } else {
      hint = 'sit-down';
    }

    return {
      reps: this.reps,
      target: this.target,
      ratio,
      progress: Math.min(1, this.reps / this.target),
      done: false,
      hint,
    };
  }
}
