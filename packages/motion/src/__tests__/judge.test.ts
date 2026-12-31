import { describe, expect, it } from 'vitest';
import {
  ArmRaiseCounter,
  dtwDistance,
  FpsMeter,
  matchSequence,
  MOTION_CONFIG,
  poseHint,
  PoseJudge,
  poseFeature,
  sequenceAgreement,
  SitStandJudge,
  SwitchJudge,
  THUMB_ORDER,
  ThumbSequenceJudge,
  TraceJudge,
  type Landmark,
  type NormalizedHand,
  type ThumbTarget,
} from '../index';
import { FIST, makeNormalizedHand, OPEN, PEACE, POINT } from './fixtures';

const open = makeNormalizedHand({ extended: OPEN });
const fist = makeNormalizedHand({ extended: FIST });
const peace = makeNormalizedHand({ extended: PEACE });

describe('PoseJudge hold timer', () => {
  it('needs confidence ≥ 0.6 and a continuous hold of 0.8 s', () => {
    const judge = new PoseJudge('open');
    // Wrong pose for 500 ms.
    let update = judge.update(fist, 0);
    expect(update.matched).toBe(false);
    expect(update.holding).toBe(false);
    expect(judge.update(fist, 500).holdMs).toBe(0);

    // Start holding at 1000 ms.
    update = judge.update(open, 1000);
    expect(update.holding).toBe(true);
    expect(update.progress).toBe(0);
    expect(update.done).toBe(false);

    update = judge.update(open, 1700);
    expect(update.done).toBe(false);
    expect(update.progress).toBeCloseTo(0.875, 5);

    update = judge.update(open, 1800);
    expect(update.done).toBe(true);
    expect(update.progress).toBe(1);
    expect(judge.done).toBe(true);

    // Stays done once finished.
    expect(judge.update(fist, 2000).done).toBe(true);
  });

  it('resets the hold when the hand drops out or the pose breaks', () => {
    const judge = new PoseJudge('open');
    judge.update(open, 0);
    expect(judge.update(open, 500).holdMs).toBe(500);
    expect(judge.update(null, 533).holdMs).toBe(0);
    judge.update(open, 1000);
    expect(judge.update(fist, 1200).holdMs).toBe(0);
    judge.update(open, 1500);
    expect(judge.update(open, 2299).done).toBe(false);
    expect(judge.update(open, 2300).done).toBe(true);
  });

  it('reset() lets the same judge run again', () => {
    const judge = new PoseJudge('fist');
    judge.update(fist, 0);
    expect(judge.update(fist, 800).done).toBe(true);
    judge.reset();
    expect(judge.done).toBe(false);
    expect(judge.update(fist, 1000).done).toBe(false);
  });

  it('uses the thresholds from the config file', () => {
    const fast = { ...MOTION_CONFIG, holdSeconds: 0.3 };
    const judge = new PoseJudge('open', fast);
    judge.update(open, 0);
    expect(judge.update(open, 300).done).toBe(true);
  });
});

describe('SwitchJudge (two hands, one step at a time)', () => {
  const leftPoint = makeNormalizedHand({ extended: POINT, handedness: 'Left' });
  const rightPeace = makeNormalizedHand({ extended: PEACE, handedness: 'Right' });
  const leftPeace = makeNormalizedHand({ extended: PEACE, handedness: 'Left' });
  const rightPoint = makeNormalizedHand({ extended: POINT, handedness: 'Right' });
  const fast = { ...MOTION_CONFIG, holdSeconds: 0.5 };
  const steps = [
    { a: 'point' as const, b: 'peace' as const },
    { a: 'peace' as const, b: 'point' as const },
  ];

  it('needs both hands on the two shapes for the hold time, then moves to the next step', () => {
    const judge = new SwitchJudge(steps, fast);
    expect(judge.update([leftPoint, rightPeace], 0).matched).toBe(true);
    expect(judge.update([leftPoint, rightPeace], 250).progress).toBeCloseTo(0.5, 5);
    const next = judge.update([leftPoint, rightPeace], 500);
    expect(next.step).toBe(1);
    expect(next.done).toBe(false);
    // Step 2 wants the hands swapped; keeping the same shapes must not count.
    expect(judge.update([leftPoint, rightPeace], 600).matched).toBe(false);
  });

  it('finishes after every step, which forces the hands to swap', () => {
    const judge = new SwitchJudge(steps, fast);
    judge.update([leftPoint, rightPeace], 0);
    judge.update([leftPoint, rightPeace], 500);
    expect(judge.update([leftPeace, rightPoint], 600).matched).toBe(true);
    const done = judge.update([leftPeace, rightPoint], 1100);
    expect(done.done).toBe(true);
    expect(judge.done).toBe(true);
  });

  it('wants each shape on the correct hand, and waits when one hand is missing', () => {
    const judge = new SwitchJudge(steps, fast);
    // Step 1 wants left = point, right = peace. The reverse must not count.
    expect(judge.update([leftPeace, rightPoint], 0).matched).toBe(false);
    const oneHand = new SwitchJudge(steps, fast);
    expect(oneHand.update([leftPoint], 0).matched).toBe(false);
    expect(oneHand.update([], 200).progress).toBe(0);
  });
});

describe('poseHint correction prompts', () => {
  const open = makeNormalizedHand({ extended: OPEN });
  const fist = makeNormalizedHand({ extended: FIST });
  const peace = makeNormalizedHand({ extended: PEACE });
  const point = makeNormalizedHand({ extended: POINT });
  const pinching = makeNormalizedHand({ extended: [false, false, true, true, true], pinch: true });

  it('asks for a hand when none is in view and says hold when the shape is right', () => {
    expect(poseHint(null, 'open')).toBe('show-hand');
    expect(poseHint(open, 'open')).toBe('hold');
    expect(poseHint(fist, 'fist')).toBe('hold');
    expect(poseHint(point, 'point')).toBe('hold');
    expect(poseHint(pinching, 'pinch')).toBe('hold');
  });

  it('tells the player which part of the shape to change', () => {
    expect(poseHint(fist, 'open')).toBe('spread-fingers');
    expect(poseHint(open, 'fist')).toBe('close-fingers');
    expect(poseHint(fist, 'point')).toBe('straighten-index');
    expect(poseHint(peace, 'point')).toBe('curl-other-fingers');
    expect(poseHint(fist, 'peace')).toBe('straighten-two');
    expect(poseHint(open, 'pinch')).toBe('pinch-fingers');
    expect(poseHint(pinching, 'peace')).toBe('straighten-two');
  });
});

describe('ArmRaiseCounter', () => {
  it('counts a raise and a lower as one repetition and finishes at the target', () => {
    const counter = new ArmRaiseCounter(2);
    counter.update(0.8);
    expect(counter.update(0.65).raised).toBe(true);
    let update = counter.update(0.8);
    expect(update.reps).toBe(1);
    expect(update.done).toBe(false);
    expect(update.hint).toBe('raise-hand');
    expect(counter.update(0.65).hint).toBe('lower-hand');
    update = counter.update(0.8);
    expect(update.reps).toBe(2);
    expect(update.done).toBe(true);
    expect(update.progress).toBe(1);
  });

  it('ignores small hand movements and frames with no hand', () => {
    const counter = new ArmRaiseCounter(1);
    counter.update(0.8);
    expect(counter.update(0.77).raised).toBe(false);
    expect(counter.update(null)).toMatchObject({ reps: 0, hint: 'show-hand' });
    expect(counter.update(0.8).reps).toBe(0);
  });
});

describe('TraceJudge (trace a shape)', () => {
  const points = [
    { x: 0.2, y: 0.2 },
    { x: 0.5, y: 0.2 },
    { x: 0.5, y: 0.5 },
  ];

  it('asks for a hand, then for the start dot, and ignores later dots until the path is followed', () => {
    const judge = new TraceJudge(points, 0.08);
    expect(judge.update(null, 0)).toMatchObject({ hint: 'show-hand', step: 0, progress: 0 });
    expect(judge.update({ x: 0.8, y: 0.8 }, 10)).toMatchObject({ hint: 'start', step: 0 });
    // Touching the last dot early does not count.
    expect(judge.update({ x: 0.5, y: 0.5 }, 20)).toMatchObject({ hint: 'start', step: 0, done: false });
  });

  it('advances one waypoint at a time and finishes at the last one', () => {
    const judge = new TraceJudge(points, 0.08);
    let update = judge.update({ x: 0.2, y: 0.2 }, 0);
    expect(update).toMatchObject({ step: 1, hint: 'next', progress: 1 / 3, matched: true });
    update = judge.update({ x: 0.5, y: 0.22 }, 10);
    expect(update.step).toBe(2);
    expect(update.done).toBe(false);
    update = judge.update({ x: 0.5, y: 0.5 }, 20);
    expect(update).toMatchObject({ done: true, progress: 1 });
    expect(judge.done).toBe(true);
    expect(judge.update({ x: 0.1, y: 0.1 }, 30).done).toBe(true);
  });
});

describe('ThumbSequenceJudge (thumb to each finger in order)', () => {
  const TIP: Record<ThumbTarget, number> = { index: 8, middle: 12, ring: 16, pinky: 20 };

  function thumbHand(pinched: ThumbTarget[]): NormalizedHand {
    const landmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x: 2, y: 2, z: 0 }));
    landmarks[4] = { x: 0, y: 0, z: 0 };
    for (const finger of THUMB_ORDER) {
      landmarks[TIP[finger]] = pinched.includes(finger) ? { x: 0.05, y: 0, z: 0 } : { x: 2, y: 0, z: 0 };
    }
    return { landmarks, handedness: 'Right' };
  }

  it('gets an ordered touch on each finger and needs a release between touches', () => {
    const judge = new ThumbSequenceJudge(THUMB_ORDER);
    expect(judge.targets).toEqual(['index', 'middle', 'ring', 'pinky']);
    expect(judge.update(null, 0)).toMatchObject({ hint: 'show-hand', target: 'index' });
    expect(judge.update(thumbHand([]), 10)).toMatchObject({ hint: 'touch', target: 'index' });

    expect(judge.update(thumbHand(['index']), 100)).toMatchObject({ hint: 'hold', matched: true, target: 'index' });
    expect(judge.update(thumbHand(['index']), 200).done).toBe(false);
    // Hold time = half of holdSeconds (0.4 s with the default 0.8 s).
    const next = judge.update(thumbHand(['index']), 500);
    expect(next).toMatchObject({ step: 1, target: 'middle', hint: 'let-go', matched: true });

    // Still holding the index finger: the middle finger must wait for a release.
    expect(judge.update(thumbHand(['index']), 600)).toMatchObject({ target: 'middle', hint: 'let-go' });
    expect(judge.update(thumbHand([]), 700)).toMatchObject({ target: 'middle', hint: 'touch' });

    // Wrong finger pinched: asks to let go and touch the middle finger.
    expect(judge.update(thumbHand(['ring']), 800)).toMatchObject({ target: 'middle', hint: 'let-go' });
    expect(judge.update(thumbHand([]), 900)).toMatchObject({ target: 'middle', hint: 'touch' });

    expect(judge.update(thumbHand(['middle']), 1000).hint).toBe('hold');
    expect(judge.update(thumbHand(['middle']), 1400)).toMatchObject({ step: 2, target: 'ring', hint: 'let-go' });
    expect(judge.update(thumbHand([]), 1500).hint).toBe('touch');
    expect(judge.update(thumbHand(['ring']), 1600).hint).toBe('hold');
    expect(judge.update(thumbHand(['ring']), 2000)).toMatchObject({ step: 3, target: 'pinky', hint: 'let-go' });
    expect(judge.update(thumbHand([]), 2100).hint).toBe('touch');
    expect(judge.update(thumbHand(['pinky']), 2200).hint).toBe('hold');
    const done = judge.update(thumbHand(['pinky']), 2600);
    expect(done).toMatchObject({ done: true, progress: 1 });
    expect(judge.done).toBe(true);
  });

  it('restarts the hold when the pinch breaks early', () => {
    const judge = new ThumbSequenceJudge(['index', 'middle']);
    judge.update(thumbHand(['index']), 0);
    judge.update(thumbHand([]), 200);
    expect(judge.update(thumbHand(['index']), 300).hint).toBe('hold');
    expect(judge.update(thumbHand(['index']), 600).step).toBe(0);
    expect(judge.update(thumbHand(['index']), 700).step).toBe(1);
  });
});

describe('SitStandJudge (stand up and sit down)', () => {
  /** Build 33 pose landmarks with shoulders at y=0.4, hips at y=0.6 and knees lower by ratio × torso. */
  function body(ratio: number, visibility = 1): Landmark[] {
    const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility }));
    for (const i of [11, 12]) landmarks[i] = { x: 0.5, y: 0.4, visibility };
    for (const i of [23, 24]) landmarks[i] = { x: 0.5, y: 0.6, visibility };
    for (const i of [25, 26]) landmarks[i] = { x: 0.5, y: 0.6 + ratio * 0.2, visibility };
    return landmarks;
  }
  const seated = body(0.1);
  const standing = body(0.9);
  const rising = body(0.5);

  it('asks for the whole body, then for the player to sit first', () => {
    const judge = new SitStandJudge(2);
    expect(judge.update(null, 0)).toMatchObject({ hint: 'show-body', done: false });
    expect(judge.update(body(0.1, 0.2), 10)).toMatchObject({ hint: 'show-body', ratio: null });
    expect(judge.update(standing, 20)).toMatchObject({ hint: 'sit-first', reps: 0 });
    expect(judge.update(seated, 100).hint).toBe('sit-first');
    expect(judge.update(seated, 450).hint).toBe('sit-first');
    expect(judge.update(seated, 500).hint).toBe('stand-up');
  });

  it('counts a rep only after standing up and sitting down again', () => {
    const judge = new SitStandJudge(2);
    judge.update(seated, 0);
    judge.update(seated, 400);
    expect(judge.update(seated, 500).hint).toBe('stand-up');

    // Halfway up is not standing yet, and it resets the hold.
    expect(judge.update(rising, 600).hint).toBe('stand-up');
    expect(judge.update(standing, 700).hint).toBe('stand-up');
    expect(judge.update(standing, 1000).hint).toBe('stand-up');
    expect(judge.update(standing, 1100)).toMatchObject({ hint: 'sit-down', reps: 0 });
    expect(judge.update(standing, 1200).hint).toBe('sit-down');

    expect(judge.update(seated, 1300).hint).toBe('sit-down');
    const one = judge.update(seated, 1700);
    expect(one).toMatchObject({ reps: 1, done: false, hint: 'stand-up', progress: 0.5 });

    judge.update(standing, 1800);
    judge.update(standing, 2200);
    expect(judge.update(standing, 2300).hint).toBe('sit-down');
    judge.update(seated, 2400);
    const done = judge.update(seated, 2800);
    expect(done).toMatchObject({ reps: 2, done: true, progress: 1 });
    expect(judge.done).toBe(true);
  });

  it('goes back to asking for the body when the player leaves the frame', () => {
    const judge = new SitStandJudge(1);
    judge.update(seated, 0);
    judge.update(seated, 400);
    judge.update(seated, 500);
    expect(judge.update(null, 600).hint).toBe('show-body');
    judge.update(standing, 700);
    expect(judge.update(standing, 1000).hint).toBe('stand-up');
    expect(judge.update(standing, 1100).hint).toBe('sit-down');
  });
});

describe('DTW sequence matching', () => {
  const openSeq = Array.from({ length: 6 }, () => poseFeature(open));
  const fistSeq = Array.from({ length: 6 }, () => poseFeature(fist));
  const peaceSeq = Array.from({ length: 5 }, () => poseFeature(peace));

  it('identical sequences have distance 0 and match', () => {
    const result = matchSequence(openSeq, openSeq);
    expect(result.distance).toBe(0);
    expect(result.matched).toBe(true);
    expect(dtwDistance(openSeq, openSeq)).toBe(0);
  });

  it('a slightly noisy repeat still matches', () => {
    const noisy = openSeq.map((f) => f.map((v) => v + (Math.random() - 0.5) * 0.08));
    const result = matchSequence(noisy, openSeq);
    expect(result.distance).toBeLessThan(MOTION_CONFIG.dtwMaxDistance);
    expect(result.matched).toBe(true);
  });

  it('a slower repeat of the same poses still matches (time warping)', () => {
    const slow = [...openSeq, ...openSeq.slice(0, 3)];
    expect(matchSequence(slow, openSeq).matched).toBe(true);
  });

  it('a different movement does not match', () => {
    expect(matchSequence(fistSeq, openSeq).matched).toBe(false);
    expect(matchSequence(peaceSeq, fistSeq).matched).toBe(false);
  });

  it('empty sequences return Infinity and never match', () => {
    expect(dtwDistance([], openSeq)).toBe(Number.POSITIVE_INFINITY);
    expect(matchSequence([], openSeq).matched).toBe(false);
  });

  it('sequenceAgreement reports the share of equal feature values', () => {
    expect(sequenceAgreement(openSeq, openSeq)).toBe(1);
    // Fist and open differ on 5 of 6 features (only "pinching" agrees).
    expect(sequenceAgreement(fistSeq, openSeq)).toBeCloseTo(1 / 6, 6);
  });
});

describe('FpsMeter', () => {
  it('reports about 30 fps for 33 ms frames and 15 fps for 66 ms frames', () => {
    const meter = new FpsMeter(10);
    for (let i = 0; i < 10; i++) meter.tick(i * 33);
    expect(meter.fps).toBeGreaterThan(29);
    expect(meter.fps).toBeLessThan(32);

    meter.reset();
    for (let i = 0; i < 10; i++) meter.tick(i * 66);
    expect(meter.fps).toBeGreaterThan(14);
    expect(meter.fps).toBeLessThan(16);
  });

  it('returns 0 until it has two frames', () => {
    const meter = new FpsMeter();
    expect(meter.tick(0)).toBe(0);
    expect(meter.tick(33)).toBe(30.3);
  });
});
