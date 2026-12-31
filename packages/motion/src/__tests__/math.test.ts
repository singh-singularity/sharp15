import { describe, expect, it } from 'vitest';
import {
  boneVectors,
  countExtendedFingers,
  countFingers,
  distance,
  fingerStates,
  HAND_CONNECTIONS,
  isPinching,
  jointAngle,
  matchAllPoses,
  matchPose,
  normalizeHand,
  palmLength,
  pinchGap,
} from '../index';
import { FIST, makeHand, makeNormalizedHand, OPEN, PEACE, PINCH, POINT, POSES } from './fixtures';

describe('landmark math', () => {
  it('jointAngle returns 180 for a straight finger and 90 for a right angle', () => {
    expect(jointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0, y: -1 })).toBeCloseTo(180, 5);
    expect(jointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90, 5);
  });

  it('palmLength is the wrist → middle MCP distance', () => {
    const landmarks = makeHand();
    expect(palmLength(landmarks)).toBeCloseTo(0.2 * palM(), 6);
  });

  it('normalizeHand puts the wrist at the origin and scales palm length to 1', () => {
    const landmarks = makeHand({ scale: 0.37, offset: { x: 0.2, y: 0.3 } });
    const hand = normalizeHand(landmarks, 'Right')!;
    expect(hand).not.toBeNull();
    expect(hand.landmarks).toHaveLength(21);
    expect(hand.landmarks[0]!.x).toBeCloseTo(0, 9);
    expect(hand.landmarks[0]!.y).toBeCloseTo(0, 9);
    expect(distance(hand.landmarks[0]!, hand.landmarks[9]!)).toBeCloseTo(1, 9);
  });

  it('mirrors the left hand so left and right hands normalise to the same frame', () => {
    const right = normalizeHand(makeHand({ handedness: 'Right', extended: OPEN }), 'Right')!;
    const left = normalizeHand(makeHand({ handedness: 'Left', extended: OPEN }), 'Left')!;
    for (let i = 0; i < 21; i++) {
      expect(left.landmarks[i]!.x).toBeCloseTo(right.landmarks[i]!.x, 9);
      expect(left.landmarks[i]!.y).toBeCloseTo(right.landmarks[i]!.y, 9);
    }
  });

  it('rejects a wrong landmark count or a zero palm', () => {
    expect(normalizeHand(makeHand().slice(0, 20), 'Right')).toBeNull();
    const flat = makeHand().map(() => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(normalizeHand(flat, 'Right')).toBeNull();
  });

  it('boneVectors covers every bone connection', () => {
    const bones = boneVectors(makeHand());
    expect(bones).toHaveLength(HAND_CONNECTIONS.length);
    expect(bones[0]).toMatchObject({ from: 0, to: 1 });
  });

  it('fingerStates reads extended and curled fingers', () => {
    expect(fingerStates(makeNormalizedHand({ extended: OPEN }))).toEqual({
      thumb: true,
      index: true,
      middle: true,
      ring: true,
      pinky: true,
    });
    expect(fingerStates(makeNormalizedHand({ extended: FIST }))).toEqual({
      thumb: false,
      index: false,
      middle: false,
      ring: false,
      pinky: false,
    });
    expect(fingerStates(makeNormalizedHand({ extended: PEACE }))).toMatchObject({
      thumb: false,
      index: true,
      middle: true,
      ring: false,
      pinky: false,
    });
  });

  it('pinch gap is under 0.25 palm for a pinch, and larger for open and fist hands', () => {
    const pinch = makeNormalizedHand({ extended: PINCH, pinch: true });
    expect(pinchGap(pinch)).toBeLessThan(0.25);
    expect(isPinching(pinch)).toBe(true);
    const open = makeNormalizedHand({ extended: OPEN });
    expect(pinchGap(open)).toBeGreaterThan(0.25);
    expect(isPinching(open)).toBe(false);
    expect(isPinching(makeNormalizedHand({ extended: FIST }))).toBe(false);
  });

  it('counts fingers for one and two hands (0–10)', () => {
    expect(countExtendedFingers(makeNormalizedHand({ extended: OPEN }))).toBe(5);
    expect(countExtendedFingers(makeNormalizedHand({ extended: FIST }))).toBe(0);
    expect(countExtendedFingers(makeNormalizedHand({ extended: PEACE }))).toBe(2);
    expect(countExtendedFingers(makeNormalizedHand({ extended: POINT }))).toBe(1);
    const two = [makeNormalizedHand({ extended: OPEN }), makeNormalizedHand({ extended: PEACE, handedness: 'Left' })];
    expect(countFingers(two)).toBe(7);
    expect(countFingers([...two, makeNormalizedHand({ extended: OPEN })])).toBe(10);
  });
});

describe('pose templates', () => {
  it('each synthetic pose matches its own template with confidence 1', () => {
    for (const pose of POSES) {
      const hand = makeNormalizedHand(pose.options);
      const match = matchPose(hand, pose.name);
      expect(match.matched).toBe(true);
      expect(match.confidence).toBe(1);
    }
  });

  it('does not confuse the five poses with each other', () => {
    for (const pose of POSES) {
      const hand = makeNormalizedHand(pose.options);
      for (const other of POSES) {
        if (other.name === pose.name) continue;
        expect(matchPose(hand, other.name).matched).toBe(false);
      }
    }
  });

  it('pinch uses the gap and ignores a curled middle finger only partly', () => {
    const pinch = makeNormalizedHand({ extended: PINCH, pinch: true });
    const relaxed = matchPose(pinch, 'pinch');
    expect(relaxed.confidence).toBe(1);
    // Gap is small but middle, ring and pinky are curled → confidence drops to 0.6, still a match.
    const curled = makeNormalizedHand({ extended: [false, false, false, false, false], pinch: true });
    const tight = matchPose(curled, 'pinch');
    expect(tight.confidence).toBeGreaterThanOrEqual(0.6);
    expect(tight.matched).toBe(true);
  });

  it('matchAllPoses checks every template', () => {
    const matches = matchAllPoses(makeNormalizedHand({ extended: OPEN }));
    expect(matches.map((m) => m.pose).sort()).toEqual(['fist', 'open', 'peace', 'pinch', 'point']);
    expect(matches.find((m) => m.pose === 'open')!.matched).toBe(true);
  });
});

function palM(): number {
  return Math.hypot(0.02, 0.92);
}
