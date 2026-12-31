'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { HandPose } from '@sharp15/core';
import {
  ArmRaiseCounter,
  countFingers,
  FpsMeter,
  HAND_CONNECTIONS,
  matchPose,
  MOTION_CONFIG,
  normalizeHand,
  poseHint,
  PoseJudge,
  SitStandJudge,
  SwitchJudge,
  THUMB_ORDER,
  ThumbSequenceJudge,
  TraceJudge,
  type Handedness,
  type NormalizedHand,
  type PoseHintCode,
  type SitStandHint,
  type SwitchStepPose,
  type ThumbHint,
  type ThumbTarget,
  type TraceHint,
  type TracePoint,
} from '@sharp15/motion';
import { BigButton, ProgressRing, colors, type StringKey } from '@sharp15/ui/web';
import { useApp } from './AppContext';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export type CameraMode = 'pose' | 'count' | 'switch' | 'arm' | 'trace' | 'thumb' | 'stand';

export interface CameraRefereeProps {
  mode: CameraMode;
  pose?: HandPose;
  holdS?: number;
  /** For mode "switch": the two-hand shapes to hold, one step at a time. */
  steps?: readonly SwitchStepPose[];
  /** For mode "arm": number of raises to count. For mode "stand": number of stand-sit reps. */
  reps?: number;
  /** For mode "trace": the waypoints to follow, in camera image coordinates. */
  trace?: readonly TracePoint[];
  traceClosed?: boolean;
  traceTolerance?: number;
  /** For mode "thumb": the fingers to touch, in order. */
  targets?: readonly ThumbTarget[];
  /** The needed movement was seen on camera (pose, switch, or arm raises). */
  onPoseDone?: () => void;
  /** For mode "count": the shown finger count was held long enough. */
  onCount?: (count: number) => void;
  /** For mode "switch": the step index changed. */
  onStepChange?: (step: number) => void;
  /** The camera could not start (no permission, no device, or model failed). */
  onError?: () => void;
}

type Status = 'idle' | 'starting' | 'running' | 'error';

/** A correction prompt, optionally tied to the left or right hand. */
interface CameraHint {
  key: StringKey;
  hand?: 'left' | 'right';
  /** Translation key for a finger name, used by the thumb-touch prompts. */
  finger?: StringKey;
}

const HAND_HINT: CameraHint = { key: 'cameraHandHint' };
const FINGER_KEYS: Record<ThumbTarget, StringKey> = {
  index: 'fingerIndex',
  middle: 'fingerMiddle',
  ring: 'fingerRing',
  pinky: 'fingerPinky',
};
const TRACE_HINTS: Record<TraceHint, StringKey> = {
  'show-hand': 'cameraHandHint',
  start: 'camTraceStart',
  next: 'camTraceNext',
};
const SIT_STAND_HINTS: Record<SitStandHint, StringKey> = {
  'show-body': 'camShowBody',
  'sit-first': 'camSitFirst',
  'stand-up': 'camStandUp',
  'sit-down': 'camSitDown',
};

const POSE_HINT_KEYS: Record<PoseHintCode, StringKey> = {
  'show-hand': 'cameraHandHint',
  hold: 'camHoldStill',
  'spread-fingers': 'camSpreadFingers',
  'close-fingers': 'camCloseFingers',
  'straighten-index': 'camStraightenIndex',
  'straighten-two': 'camStraightenTwo',
  'curl-other-fingers': 'camCurlOther',
  'pinch-fingers': 'camPinch',
};

interface LandmarkerLike {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    landmarks: Array<Array<{ x: number; y: number; z: number; visibility?: number }>>;
    handedness?: Array<Array<{ categoryName?: string }>>;
  };
  close?: () => void;
}

/** Body joints drawn over the video in sit-to-stand mode. */
const BODY_LINKS: ReadonlyArray<readonly [number, number]> = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [24, 26],
  [25, 27],
  [26, 28],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
];

/** Draw the shape to trace and mark the next waypoint in yellow. */
function drawTraceGuide(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: readonly TracePoint[],
  closed: boolean,
  step: number,
) {
  ctx.lineWidth = Math.max(5, width / 80);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * width, p.y * height) : ctx.lineTo(p.x * width, p.y * height)));
  if (closed) ctx.closePath();
  ctx.stroke();
  points.forEach((p, i) => {
    const next = i === step && step < points.length;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, next ? Math.max(10, width / 36) : Math.max(5, width / 90), 0, Math.PI * 2);
    ctx.fillStyle = next ? '#FFD166' : i < step ? '#15803D' : 'rgba(255,255,255,0.85)';
    ctx.fill();
    if (next) {
      ctx.strokeStyle = '#14212B';
      ctx.lineWidth = Math.max(2, width / 200);
      ctx.stroke();
    }
  });
}

/** Draw the shoulders, hips, knees and ankles over the video. */
function drawBody(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pose: readonly { x: number; y: number; visibility?: number }[] | undefined,
) {
  if (!pose) return;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, width / 200);
  for (const [a, b] of BODY_LINKS) {
    const p = pose[a];
    const q = pose[b];
    if (!p || !q) continue;
    ctx.beginPath();
    ctx.moveTo(p.x * width, p.y * height);
    ctx.lineTo(q.x * width, q.y * height);
    ctx.stroke();
  }
  ctx.fillStyle = '#FFD166';
  for (const index of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = pose[index];
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, Math.max(4, width / 110), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * On-device hand and body referee. Frames are read straight from the video
 * element by MediaPipe on this device. Nothing is uploaded or stored. The round
 * moves on by itself only when the movement is actually seen.
 */
export function CameraReferee({
  mode,
  pose,
  holdS,
  steps,
  reps,
  trace,
  traceClosed,
  traceTolerance,
  targets,
  onPoseDone,
  onCount,
  onStepChange,
  onError,
}: CameraRefereeProps) {
  const { tr } = useApp();
  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState(0);
  const [fps, setFps] = useState(0);
  const [shownCount, setShownCount] = useState<number | null>(null);
  const [shownReps, setShownReps] = useState(0);
  const [shownStep, setShownStep] = useState(0);
  const [hint, setHint] = useState<CameraHint>(HAND_HINT);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<LandmarkerLike | null>(null);
  const rafRef = useRef<number | null>(null);
  const meterRef = useRef(new FpsMeter());
  const judgeRef = useRef<PoseJudge | null>(null);
  const switchJudgeRef = useRef<SwitchJudge | null>(null);
  const armRef = useRef<{ counter: ArmRaiseCounter; target: number } | null>(null);
  const traceJudgeRef = useRef<TraceJudge | null>(null);
  const thumbJudgeRef = useRef<ThumbSequenceJudge | null>(null);
  const standJudgeRef = useRef<SitStandJudge | null>(null);
  const stepRef = useRef(0);
  const doneRef = useRef(false);
  const activeRef = useRef(false);
  const genRef = useRef(0);
  const runStartRef = useRef(0);
  const lastUiRef = useRef(0);
  const stableRef = useRef<{ count: number; since: number } | null>(null);
  const onPoseDoneRef = useRef(onPoseDone);
  const onCountRef = useRef(onCount);
  const onStepChangeRef = useRef(onStepChange);
  const onErrorRef = useRef(onError);
  onPoseDoneRef.current = onPoseDone;
  onCountRef.current = onCount;
  onStepChangeRef.current = onStepChange;
  onErrorRef.current = onError;

  const stop = useCallback(() => {
    activeRef.current = false;
    genRef.current += 1;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    try {
      landmarkerRef.current?.close?.();
    } catch {
      // ignore
    }
    landmarkerRef.current = null;
    setStatus((s) => (s === 'error' ? s : 'idle'));
  }, []);

  useEffect(() => stop, [stop]);

  const runLoop = useCallback(() => {
    const loop = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      const canvas = canvasRef.current;
      if (!video || !landmarker || doneRef.current) return;
      rafRef.current = requestAnimationFrame(loop);
      if (video.readyState < 2 || video.videoWidth === 0) return;
      const now = performance.now();
      let result;
      try {
        result = landmarker.detectForVideo(video, now);
      } catch {
        return;
      }
      const newFps = meterRef.current.tick(now);

      // Draw the video frame + landmarks on the overlay canvas (mirrored together).
      if (canvas) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(250,246,238,0.25)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          if (mode === 'trace' && trace && trace.length > 0) {
            drawTraceGuide(ctx, canvas.width, canvas.height, trace, traceClosed ?? true, traceJudgeRef.current?.step ?? 0);
          } else if (mode === 'stand') {
            drawBody(ctx, canvas.width, canvas.height, result.landmarks[0]);
          } else {
            for (const hand of result.landmarks) {
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = Math.max(2, canvas.width / 220);
              for (const [a, b] of HAND_CONNECTIONS) {
                const p = hand[a];
                const q = hand[b];
                if (!p || !q) continue;
                ctx.beginPath();
                ctx.moveTo(p.x * canvas.width, p.y * canvas.height);
                ctx.lineTo(q.x * canvas.width, q.y * canvas.height);
                ctx.stroke();
              }
              ctx.fillStyle = '#FFD166';
              for (const p of hand) {
                ctx.beginPath();
                ctx.arc(p.x * canvas.width, p.y * canvas.height, Math.max(4, canvas.width / 110), 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
      }

      const hands: NormalizedHand[] = [];
      if (mode !== 'stand') {
        result.landmarks.forEach((landmarks, i) => {
          const label = result.handedness?.[i]?.[0]?.categoryName;
          const handedness: Handedness = label === 'Left' ? 'Left' : 'Right';
          const normalized = normalizeHand(landmarks, handedness);
          if (normalized) hands.push(normalized);
        });
      }

      let uiProgress: number | null = null;
      let uiCount: number | null = null;
      let uiReps: number | null = null;
      let uiStep: number | null = null;
      let uiHint: CameraHint = { key: 'camHoldStill' };

      if (mode === 'trace' && traceJudgeRef.current) {
        const tip = result.landmarks[0]?.[8] ?? null;
        const update = traceJudgeRef.current.update(tip ? { x: tip.x, y: tip.y } : null, now);
        uiProgress = update.progress;
        uiHint = { key: TRACE_HINTS[update.hint] };
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'thumb' && thumbJudgeRef.current) {
        const update = thumbJudgeRef.current.update(hands[0] ?? null, now);
        uiProgress = update.progress;
        uiStep = update.step;
        const thumbHints: Record<ThumbHint, CameraHint> = {
          'show-hand': HAND_HINT,
          hold: { key: 'camHoldStill' },
          'let-go': { key: 'thumbLetGo', finger: FINGER_KEYS[update.target] },
          touch: { key: 'thumbTouch', finger: FINGER_KEYS[update.target] },
        };
        uiHint = thumbHints[update.hint];
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'stand' && standJudgeRef.current) {
        const update = standJudgeRef.current.update(result.landmarks[0] ?? null, now);
        uiProgress = update.progress;
        uiReps = update.reps;
        uiHint = { key: SIT_STAND_HINTS[update.hint] };
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'pose' && judgeRef.current) {
        const first = hands[0] ?? null;
        const update = judgeRef.current.update(first, now);
        uiProgress = update.progress;
        uiHint = { key: POSE_HINT_KEYS[poseHint(first, pose ?? 'open', MOTION_CONFIG)] };
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'switch' && switchJudgeRef.current) {
        const update = switchJudgeRef.current.update(hands, now);
        uiProgress = update.progress;
        uiStep = update.step;
        const step = steps?.[update.step];
        const left = hands.find((h) => h.handedness === 'Left');
        const right = hands.find((h) => h.handedness === 'Right');
        if (!step) {
          uiHint = { key: 'camHoldStill' };
        } else if (!left || !right) {
          uiHint = { key: 'camShowBothHands' };
        } else if (!matchPose(left, step.a, MOTION_CONFIG).matched) {
          uiHint = { key: POSE_HINT_KEYS[poseHint(left, step.a, MOTION_CONFIG)], hand: 'left' };
        } else if (!matchPose(right, step.b, MOTION_CONFIG).matched) {
          uiHint = { key: POSE_HINT_KEYS[poseHint(right, step.b, MOTION_CONFIG)], hand: 'right' };
        }
        if (update.step !== stepRef.current) {
          stepRef.current = update.step;
          onStepChangeRef.current?.(update.step);
        }
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'arm' && armRef.current) {
        const wristY = result.landmarks[0]?.[0]?.y ?? null;
        const update = armRef.current.counter.update(wristY);
        uiProgress = update.progress;
        uiReps = update.reps;
        uiHint = {
          key:
            update.hint === 'show-hand'
              ? 'cameraHandHint'
              : update.hint === 'raise-hand'
                ? 'camRaiseHand'
                : 'camLowerHand',
        };
        if (update.done && !doneRef.current) {
          doneRef.current = true;
          stop();
          onPoseDoneRef.current?.();
          return;
        }
      } else if (mode === 'count') {
        // No hand in view: show 0, but wait for a real hand before taking an answer.
        if (hands.length === 0) {
          stableRef.current = null;
          uiCount = 0;
          uiProgress = 0;
          if (now - lastUiRef.current > 100) {
            lastUiRef.current = now;
            setFps(newFps);
            setShownCount(null);
            setHint(HAND_HINT);
            setProgress(0);
          }
          return;
        }
        uiHint = { key: 'camHoldStill' };
        const count = countFingers(hands);
        uiCount = count;
        const stable = stableRef.current;
        if (stable && stable.count === count) {
          const held = now - stable.since;
          const need = (holdS ?? 1) * 1000;
          uiProgress = Math.min(1, held / need);
          if (held >= need && !doneRef.current) {
            doneRef.current = true;
            stop();
            onCountRef.current?.(count);
            return;
          }
        } else {
          stableRef.current = { count, since: now };
          uiProgress = 0;
        }
      }

      if (now - lastUiRef.current > 100) {
        lastUiRef.current = now;
        setFps(newFps);
        setHint((prev) =>
          prev.key === uiHint.key && prev.hand === uiHint.hand && prev.finger === uiHint.finger ? prev : uiHint,
        );
        if (uiProgress !== null) setProgress(uiProgress);
        if (uiCount !== null) setShownCount(uiCount);
        if (uiReps !== null) setShownReps(uiReps);
        if (uiStep !== null) setShownStep(uiStep);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [mode, holdS, steps, trace, traceClosed, stop]);

  const start = useCallback(async () => {
    if (activeRef.current) return;
    activeRef.current = true;
    const gen = ++genRef.current;
    const stale = () => genRef.current !== gen;
    setStatus('starting');
    setProgress(0);
    setShownCount(null);
    setShownReps(0);
    setShownStep(0);
    setHint(HAND_HINT);
    doneRef.current = false;
    stepRef.current = 0;
    stableRef.current = null;
    meterRef.current.reset();
    judgeRef.current =
      mode === 'pose' && pose
        ? new PoseJudge(pose, { ...MOTION_CONFIG, holdSeconds: holdS ?? MOTION_CONFIG.holdSeconds })
        : null;
    switchJudgeRef.current =
      mode === 'switch' && steps && steps.length > 0
        ? new SwitchJudge(steps, { ...MOTION_CONFIG, holdSeconds: holdS ?? MOTION_CONFIG.holdSeconds })
        : null;
    armRef.current =
      mode === 'arm'
        ? { counter: new ArmRaiseCounter(reps ?? 3), target: Math.max(1, reps ?? 3) }
        : null;
    traceJudgeRef.current =
      mode === 'trace' && trace && trace.length > 0 ? new TraceJudge(trace, traceTolerance ?? 0.09) : null;
    thumbJudgeRef.current =
      mode === 'thumb' ? new ThumbSequenceJudge(targets && targets.length > 0 ? targets : THUMB_ORDER) : null;
    standJudgeRef.current = mode === 'stand' ? new SitStandJudge(reps ?? 2) : null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      if (stale()) {
        // A newer start or a stop happened while the camera was opening.
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('no video element');
      video.srcObject = stream;
      await video.play();
      if (stale()) return;
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      // Sit-to-stand reads the full body; the other modes only need the hands.
      const createLandmarker = (delegate: 'GPU' | 'CPU') =>
        mode === 'stand'
          ? vision.PoseLandmarker.createFromOptions(fileset, {
              runningMode: 'VIDEO',
              numPoses: 1,
              baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
            })
          : vision.HandLandmarker.createFromOptions(fileset, {
              runningMode: 'VIDEO',
              numHands: 2,
              baseOptions: { modelAssetPath: MODEL_URL, delegate },
            });
      let landmarker;
      try {
        landmarker = await createLandmarker('GPU');
      } catch {
        // Some Macs and older laptops cannot use the GPU path; the CPU path still works.
        landmarker = await createLandmarker('CPU');
      }
      if (stale()) {
        try {
          landmarker.close?.();
        } catch {
          // ignore
        }
        return;
      }
      landmarkerRef.current = landmarker as unknown as LandmarkerLike;
      runStartRef.current = performance.now();
      setStatus('running');
      runLoop();
    } catch {
      if (stale()) return;
      stop();
      setStatus('error');
      onErrorRef.current?.();
    }
  }, [mode, pose, holdS, steps, reps, trace, traceTolerance, targets, runLoop, stop]);

  // Opening this round was already a tap by the user, so start the camera at
  // once instead of asking for a second tap.
  useEffect(() => {
    void start();
  }, [start]);

  const ringValue = progress;
  const thumbCount = targets && targets.length > 0 ? targets.length : THUMB_ORDER.length;
  const badge =
    mode === 'count' && shownCount !== null
      ? ` · ${shownCount} 👆`
      : mode === 'switch' && steps && steps.length > 0
        ? ` · ${shownStep + 1}/${steps.length}`
        : mode === 'thumb'
          ? ` · ${Math.min(shownStep + 1, thumbCount)}/${thumbCount}`
          : mode === 'arm'
            ? ` · ${shownReps}/${Math.max(1, reps ?? 3)}`
            : mode === 'stand'
              ? ` · ${shownReps}/${Math.max(1, reps ?? 2)}`
              : '';

  return (
    <div data-testid="camera-referee" data-mode={mode} data-status={status}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 520,
          aspectRatio: '4 / 3',
          borderRadius: 20,
          overflow: 'hidden',
          background: '#1c2a2f',
          margin: '0 auto 12px',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label={tr('cameraOn')}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)',
            display: status === 'running' || status === 'starting' ? 'block' : 'none',
          }}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: 'scaleX(-1)',
            display: status === 'running' ? 'block' : 'none',
          }}
        />
        {status === 'running' ? (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            <ProgressRing
              value={ringValue}
              size={170}
              stroke={14}
              color={ringValue >= 1 ? '#15803D' : '#FFFFFF'}
              trackColor="rgba(255,255,255,0.25)"
              ariaLabel={tr('holdPose')}
            />
          </div>
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, textAlign: 'center', color: '#FFFDF8', fontSize: 20 }}>
            {status === 'starting'
              ? tr('cameraStarting')
              : status === 'error'
                ? tr('cameraUnavailable')
                : mode === 'count'
                  ? tr('showAnswer')
                  : mode === 'stand'
                    ? tr('camShowBody')
                    : mode === 'trace' || mode === 'thumb'
                      ? tr('cameraHandHint')
                      : tr('mirrorPrompt')}
          </div>
        )}
        {status === 'running' ? (
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              background: 'rgba(20,33,43,0.75)',
              color: '#FFFDF8',
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            {fps} fps{badge}
            {fps > 0 && fps < MOTION_CONFIG.minFps && performance.now() - runStartRef.current > 3000
              ? ` · ${tr('cameraSlow')}`
              : ''}
          </div>
        ) : null}
        {status === 'running' ? (
          <div
            data-testid="camera-hand-hint"
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              right: 8,
              textAlign: 'center',
              background: 'rgba(20,33,43,0.78)',
              color: '#FFFDF8',
              padding: '6px 10px',
              borderRadius: 12,
              fontSize: 19,
              fontWeight: 700,
            }}
          >
            {(() => {
              const text = tr(hint.key, hint.finger ? { finger: tr(hint.finger) } : undefined);
              return hint.hand ? `${tr(hint.hand === 'left' ? 'leftHand' : 'rightHand')}: ${text}` : text;
            })()}
          </div>
        ) : null}
      </div>
      {status === 'idle' || status === 'error' ? (
        <div style={{ textAlign: 'center' }}>
          <BigButton
            label={tr('cameraStart')}
            onClick={() => void start()}
            variant="secondary"
            testId="camera-start"
          />
          <p style={{ fontSize: 18, color: colors.inkSoft, marginTop: 8 }}>{tr('cameraOn')}</p>
        </div>
      ) : null}
    </div>
  );
}
