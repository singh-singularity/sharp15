export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type Handedness = 'Left' | 'Right';

/**
 * A hand in canonical coordinates: wrist at (0, 0), palm length
 * (wrist → middle MCP) = 1, left hand mirrored to the right-hand frame.
 */
export interface NormalizedHand {
  landmarks: Landmark[];
  handedness: Handedness;
}

export interface BoneVector {
  from: number;
  to: number;
  dx: number;
  dy: number;
  dz: number;
}
