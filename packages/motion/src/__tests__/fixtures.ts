import { normalizeHand } from '../normalize';
import type { Handedness, Landmark, NormalizedHand } from '../types';

export type FingerTuple = [boolean, boolean, boolean, boolean, boolean];

export interface HandOptions {
  /** [thumb, index, middle, ring, pinky] */
  extended?: FingerTuple;
  /** Bring thumb tip and index tip close together (pinch). */
  pinch?: boolean;
  handedness?: Handedness;
  /** Image-space scale and offset so normalisation has work to do. */
  scale?: number;
  offset?: { x: number; y: number };
}

type Point = [number, number];

const FINGER_DEFS: Array<{ name: 'index' | 'middle' | 'ring' | 'pinky'; mcp: Point; dir: Point; index: number }> = [
  { name: 'index', mcp: [0.28, 0.85], dir: [0.15, 1], index: 5 },
  { name: 'middle', mcp: [0.02, 0.92], dir: [0, 1], index: 9 },
  { name: 'ring', mcp: [-0.24, 0.88], dir: [-0.15, 1], index: 13 },
  { name: 'pinky', mcp: [-0.47, 0.8], dir: [-0.3, 1], index: 17 },
];

function unit(v: Point): Point {
  const l = Math.hypot(v[0], v[1]);
  return [v[0] / l, v[1] / l];
}

/** Canonical right-hand skeleton in "palm ~ 0.92" units. */
function canonicalHand(extended: FingerTuple, pinch: boolean): Point[] {
  const pts: Point[] = Array.from({ length: 21 }, () => [0, 0]);
  pts[0] = [0, 0];
  // Thumb: 1 CMC, 2 MCP, 3 IP, 4 TIP
  pts[1] = [0.22, 0.18];
  pts[2] = [0.42, 0.42];
  if (extended[0]) {
    pts[3] = [0.62, 0.66];
    pts[4] = [0.8, 0.88];
  } else {
    pts[3] = [0.46, 0.48];
    pts[4] = [0.34, 0.56];
  }
  FINGER_DEFS.forEach((def, i) => {
    const on = extended[i + 1];
    const d = unit(def.dir);
    const perp: Point = [-d[1], d[0]];
    const mcp = def.mcp;
    let pip: Point;
    let dip: Point;
    let tip: Point;
    if (on) {
      pip = [mcp[0] + d[0] * 0.38, mcp[1] + d[1] * 0.38];
      dip = [pip[0] + d[0] * 0.16, pip[1] + d[1] * 0.16];
      tip = [dip[0] + d[0] * 0.16, dip[1] + d[1] * 0.16];
    } else {
      pip = [mcp[0] + d[0] * 0.22, mcp[1] + d[1] * 0.22];
      const fold: Point = [-d[0] * 0.06 + perp[0] * 0.22, -d[1] * 0.06 + perp[1] * 0.22];
      dip = [pip[0] + fold[0] * 0.6, pip[1] + fold[1] * 0.6];
      tip = [pip[0] + fold[0], pip[1] + fold[1]];
    }
    pts[def.index] = mcp;
    pts[def.index + 1] = pip;
    pts[def.index + 2] = dip;
    pts[def.index + 3] = tip;
  });
  if (pinch) {
    // Thumb tip and index tip almost touch: gap 0.05 canonical ≈ 0.054 palm.
    pts[4] = [0.48, 1.0];
    pts[8] = [0.53, 1.0];
  }
  return pts;
}

/** Build 21 raw image-space landmarks for a synthetic hand. */
export function makeHand(options: HandOptions = {}): Landmark[] {
  const extended = options.extended ?? [true, true, true, true, true];
  const pinch = options.pinch ?? false;
  const handedness = options.handedness ?? 'Right';
  const scale = options.scale ?? 0.2;
  const offset = options.offset ?? { x: 0.5, y: 0.8 };
  const canonical = canonicalHand(extended, pinch);
  return canonical.map(([x, y]) => ({
    x: offset.x + (handedness === 'Left' ? -x : x) * scale,
    y: offset.y - y * scale,
    z: 0,
  }));
}

/** Build a raw hand and normalise it in one step. */
export function makeNormalizedHand(options: HandOptions = {}): NormalizedHand {
  const handedness = options.handedness ?? 'Right';
  const hand = normalizeHand(makeHand(options), handedness);
  if (!hand) throw new Error('fixture hand could not be normalised');
  return hand;
}

export const OPEN: FingerTuple = [true, true, true, true, true];
export const FIST: FingerTuple = [false, false, false, false, false];
export const PINCH: FingerTuple = [false, false, true, true, true];
export const POINT: FingerTuple = [false, true, false, false, false];
export const PEACE: FingerTuple = [false, true, true, false, false];

export const POSES: Array<{ name: 'open' | 'fist' | 'pinch' | 'point' | 'peace'; options: HandOptions }> = [
  { name: 'open', options: { extended: OPEN } },
  { name: 'fist', options: { extended: FIST } },
  { name: 'pinch', options: { extended: PINCH, pinch: true } },
  { name: 'point', options: { extended: POINT } },
  { name: 'peace', options: { extended: PEACE } },
];
