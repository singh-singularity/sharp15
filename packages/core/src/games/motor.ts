import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { GameDefinition, HandPose, Localized } from '../types';
import { makeChoice, option } from './util';
import type { ChoiceRound } from '../types';

export const POSE_LABELS: Record<HandPose, Localized> = {
  open: loc('Open palm', 'खुली हथेली'),
  fist: loc('Fist', 'मुट्ठी'),
  pinch: loc('Thumb and index finger pinch', 'अंगूठा और तर्जनी चिमटी'),
  point: loc('Point with one finger', 'एक उँगली से इशारा'),
  peace: loc('Two fingers up', 'दो उँगलियाँ ऊपर'),
};

export interface CameraRound {
  kind: 'camera';
  pose: HandPose;
  poseLabel: Localized;
  instruction: Localized;
  holdS: number;
  prompt: Localized;
  doneLabel: Localized;
  skipLabel: Localized;
  /** Show the seated + stop-if-it-hurts card before this round. */
  safety: boolean;
}

export const SAFETY_CARD = {
  title: loc('Before we start', 'शुरू करने से पहले'),
  body: loc(
    'Move slowly. Use a sturdy chair for the standing exercise and hold it if you need to. Stop if anything hurts. Stop if you feel dizzy.',
    'धीरे-धीरे कीजिए। खड़े होने वाले अभ्यास के लिए मज़बूत कुर्सी रखिए और ज़रूरत हो तो उसे पकड़िए। कहीं दर्द हो तो रुक जाइए। चक्कर आएँ तो रुक जाइए।',
  ),
  ok: loc('I am ready', 'मैं तैयार हूँ'),
};

export interface ArmRound {
  kind: 'arm';
  reps: number;
  instruction: Localized;
  prompt: Localized;
  safety: boolean;
  skipLabel: Localized;
}

function armRound(reps: number, safety: boolean): ArmRound {
  const instruction = loc(
    'Sit tall. Keep your hand in the camera view. Start with your hand low, raise it up, then lower it.',
    'सीधे बैठिए। हाथ कैमरे के सामने रखिए। हाथ नीचे से ऊपर उठाइए, फिर नीचे लाइए।',
  );
  return {
    kind: 'arm',
    reps,
    instruction,
    prompt: loc('Raise your hand up, then lower it.', 'हाथ ऊपर उठाइए, फिर नीचे लाइए।'),
    safety,
    skipLabel: loc('Skip for now', 'अभी छोड़िए'),
  };
}

function handHint(
  pose: Exclude<HandPose, 'pinch'>,
  doneLabel: Localized,
): Pick<CameraRound, 'pose' | 'poseLabel' | 'instruction' | 'prompt' | 'doneLabel' | 'skipLabel'> {
  const instruction =
    pose === 'open'
      ? loc('Open your hand wide.', 'हाथ खोलकर फैलाइए।')
      : loc('Close your hand into a fist.', 'हाथ बंद कर मुट्ठी बनाइए।');
  return {
    pose,
    poseLabel: POSE_LABELS[pose],
    instruction,
    prompt: instruction,
    doneLabel,
    skipLabel: loc('Skip for now', 'अभी छोड़िए'),
  };
}

export const WARMUP_ROUNDS = 8;

export const warmUp: GameDefinition<CameraRound | ArmRound> = {
  id: 'warm-up',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: WARMUP_ROUNDS,
  title: loc('Hand warm-up', 'हाथों की गरमाहट'),
  instructions: loc(
    'Sit comfortably. Open and close your fists, touch your thumb to each finger, then raise and lower your hand. Stop if anything hurts.',
    'आराम से बैठिए। मुट्ठी खोलिए और बंद कीजिए, अंगूठे से हर उँगली छुइए, फिर हाथ ऊपर-नीचे कीजिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(_level, _rng, trial) {
    const doneLabel = loc('I did it', 'मैंने कर लिया');
    if (trial >= 6) {
      return armRound(trial === 6 ? 3 : 4, false);
    }
    if (trial >= 4) {
      const instruction = loc(
        'Touch your thumb to each finger, one by one.',
        'अंगूठे से एक-एक कर हर उँगली छुइए।',
      );
      return {
        kind: 'camera',
        pose: 'pinch',
        poseLabel: POSE_LABELS.pinch,
        instruction,
        holdS: 1.0,
        prompt: instruction,
        doneLabel,
        skipLabel: loc('Skip for now', 'अभी छोड़िए'),
        safety: trial === 0,
      };
    }
    return {
      ...handHint(trial % 2 === 0 ? 'open' : 'fist', doneLabel),
      kind: 'camera',
      holdS: 1.0,
      safety: trial === 0,
    };
  },
  asChoice(round) {
    if (round.kind === 'arm') {
      return makeChoice(round.prompt, [option(loc('I did it', 'मैंने कर लिया')), option(round.skipLabel)], 0, {
        display: `${round.reps} ×`,
      });
    }
    return cameraFallbackChoice(round);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'warmup' }),
};

/** Poses allowed at a level: the hand shape gets harder as the level rises. */
export function posePoolFor(level: number): HandPose[] {
  if (level <= 5) return ['open', 'fist'];
  if (level <= 10) return ['open', 'fist', 'pinch'];
  if (level <= 15) return ['open', 'fist', 'pinch', 'point'];
  return ['open', 'fist', 'pinch', 'point', 'peace'];
}

export const mirrorThePose: GameDefinition<CameraRound> = {
  id: 'mirror-the-pose',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Mirror the Pose', 'मुद्रा की नक़ल'),
  instructions: loc(
    'Sit comfortably. Make the hand shape shown, in front of the camera. Hold it still. Stop if anything hurts.',
    'आराम से बैठिए। दिखाई गई हाथ की मुद्रा कैमरे के सामने बनाइए। उसे स्थिर रखिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(level, rng) {
    const pose = rng.pick(posePoolFor(level));
    const doneLabel = loc('I did it', 'मैंने कर लिया');
    return {
      kind: 'camera',
      pose,
      poseLabel: POSE_LABELS[pose],
      instruction: loc('Copy this hand shape in front of the camera.', 'कैमरे के सामने यही हाथ की मुद्रा बनाइए।'),
      holdS: Math.max(0.8, 1.6 - level * 0.04),
      prompt: loc('Copy this hand shape. Hold it still.', 'यही हाथ की मुद्रा बनाइए। उसे स्थिर रखिए।'),
      doneLabel,
      skipLabel: loc('Skip for now', 'अभी छोड़िए'),
      safety: false,
    };
  },
  asChoice(round) {
    return cameraFallbackChoice(round);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'motor' }),
};

function cameraFallbackChoice(round: CameraRound): ChoiceRound {
  return makeChoice(round.prompt, [option(round.doneLabel), option(round.skipLabel)], 0, {
    display: round.poseLabel.en,
  });
}

export interface SwitchStep {
  a: HandPose;
  b: HandPose;
}

export interface SwitchRound {
  kind: 'switch';
  /** Each step shows one hand shape on one hand and the other shape on the other hand. */
  steps: SwitchStep[];
  holdS: number;
  instruction: Localized;
  prompt: Localized;
  safety: boolean;
  skipLabel: Localized;
}

/**
 * Rabbit and gun: one hand makes a gun (one finger), the other a rabbit (two
 * fingers). Swap them on every step. The camera checks both hands.
 */
export const handSwitch: GameDefinition<SwitchRound> = {
  id: 'hand-switch',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Rabbit and Gun', 'खरगोश और पिस्तौल'),
  instructions: loc(
    'Sit comfortably. Make a gun with one hand (one finger) and a rabbit with the other (two fingers). Swap the shapes with each step. Stop if anything hurts.',
    'आराम से बैठिए। एक हाथ से पिस्तौल बनाइए (एक उँगली) और दूसरे से खरगोश (दो उँगलियाँ)। हर कदम पर हाथ बदलिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(level, _rng, trial) {
    const swaps = level <= 5 ? 2 : level <= 10 ? 3 : level <= 15 ? 4 : 6;
    const steps: SwitchStep[] = Array.from({ length: swaps }, (_, i) =>
      i % 2 === 0 ? { a: 'point', b: 'peace' } : { a: 'peace', b: 'point' },
    );
    return {
      kind: 'switch',
      steps,
      holdS: Math.max(0.8, 1.7 - level * 0.045),
      instruction: loc(
        'One hand makes a gun. The other hand makes a rabbit.',
        'एक हाथ से पिस्तौल बनाइए। दूसरे हाथ से खरगोश।',
      ),
      prompt: loc('Make the shapes shown, then swap your hands.', 'दिखाए आकार बनाइए, फिर हाथ बदलिए।'),
      safety: trial === 0,
      skipLabel: loc('Skip for now', 'अभी छोड़िए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'motor' }),
};

export interface FingersRound {
  kind: 'fingers';
  question: Localized;
  answer: number;
  prompt: Localized;
  holdS: number;
  doneLabel: Localized;
}

export const answerWithFingers: GameDefinition<FingersRound> = {
  id: 'answer-with-fingers',
  domain: 'motor',
  inputs: ['camera', 'voice', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Answer with Fingers', 'उँगलियों से जवाब'),
  instructions: loc(
    'Listen to the question. Show the answer with your fingers, zero to ten. Stay seated. Stop if anything hurts.',
    'सवाल सुनिए। जवाब उँगलियों से दिखाइए, शून्य से दस तक। बैठे रहिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(level, rng) {
    let a: number;
    let b: number;
    let answer: number;
    let question: Localized;
    const mode = level < 12 ? rng.pick(['add', 'sub'] as const) : rng.pick(['add', 'sub', 'missing', 'twostep'] as const);
    if (mode === 'add' || mode === 'sub') {
      a = rng.int(1, 9);
      b = rng.int(1, Math.max(1, 10 - a));
      if (rng.chance(0.5)) {
        answer = a + b;
        question = loc(
          `What is ${a} plus ${b}?`,
          `${a} और ${b} मिलाकर कितने?`,
        );
      } else {
        const big = Math.max(a, b);
        const small = Math.min(a, b);
        answer = big - small;
        question = loc(
          `What is ${big} minus ${small}?`,
          `${big} में से ${small} कम कितने?`,
        );
      }
    } else if (mode === 'missing') {
      a = rng.int(1, 7);
      answer = 10 - a;
      question = loc(
        `Ten fingers in all. I show ${a}. How many are hidden?`,
        `दस उँगलियाँ हैं। मैंने ${a} दिखाईं। कितनी छिपी हैं?`,
      );
    } else {
      a = rng.int(1, 4);
      b = rng.int(1, 4);
      const c = rng.int(1, Math.max(1, 10 - a - b));
      answer = a + b + c;
      question = loc(
        `What is ${a} plus ${b} plus ${c}?`,
        `${a} और ${b} और ${c} मिलाकर कितने?`,
      );
    }
    return {
      kind: 'fingers',
      question,
      answer,
      prompt: loc('Answer with your fingers, zero to ten.', 'उँगलियों से जवाब दीजिए, शून्य से दस तक।'),
      holdS: 1.0,
      doneLabel: loc('I showed it', 'मैंने दिखा दिया'),
    };
  },
  asChoice(round) {
    return makeChoice(
      round.question,
      Array.from({ length: 11 }, (_, n) => option(String(n))),
      round.answer,
      { revealMs: 0 },
    );
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'dual-task' }),
};

/* -------------------------------- trace a shape ------------------------------ */

export type TraceShapeName = 'circle' | 'square' | 'triangle' | 'diamond';

export interface TracePoint {
  x: number;
  y: number;
}

export interface TraceRound {
  kind: 'trace';
  shape: TraceShapeName;
  shapeLabel: Localized;
  /** Waypoints in camera image coordinates (0..1), in path order. */
  points: TracePoint[];
  closed: boolean;
  /** How close the fingertip must get to a waypoint, in image units. */
  tolerance: number;
  instruction: Localized;
  prompt: Localized;
  skipLabel: Localized;
}

const pt = (x: number, y: number): TracePoint => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });

function circlePoints(count: number): TracePoint[] {
  const points: TracePoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    // The camera preview is 4:3, so x uses a smaller radius to look round on screen.
    points.push(pt(0.5 + Math.cos(angle) * 0.17, 0.5 + Math.sin(angle) * 0.22));
  }
  return points;
}

const TRACE_SHAPES: Record<TraceShapeName, { label: Localized; points: TracePoint[] }> = {
  circle: { label: loc('Circle', 'गोल'), points: circlePoints(10) },
  square: {
    label: loc('Square', 'चौकोर'),
    points: [
      pt(0.33, 0.28), pt(0.415, 0.28), pt(0.5, 0.28), pt(0.585, 0.28), pt(0.67, 0.28),
      pt(0.67, 0.5), pt(0.67, 0.72), pt(0.5, 0.72), pt(0.33, 0.72), pt(0.33, 0.5),
    ],
  },
  triangle: {
    label: loc('Triangle', 'तिरकोन'),
    points: [pt(0.5, 0.26), pt(0.605, 0.48), pt(0.71, 0.7), pt(0.5, 0.7), pt(0.29, 0.7), pt(0.395, 0.48)],
  },
  diamond: {
    label: loc('Diamond', 'हीरा'),
    points: [
      pt(0.5, 0.25), pt(0.6, 0.375), pt(0.7, 0.5), pt(0.6, 0.625),
      pt(0.5, 0.75), pt(0.4, 0.625), pt(0.3, 0.5), pt(0.4, 0.375),
    ],
  },
};

export function traceShapeFor(level: number): TraceShapeName {
  if (level <= 5) return 'circle';
  if (level <= 10) return 'square';
  if (level <= 15) return 'triangle';
  return 'diamond';
}

export const traceShape: GameDefinition<TraceRound> = {
  id: 'trace-shape',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Trace a Shape', 'आकार बनाइए'),
  instructions: loc(
    'Sit comfortably. Hold your hand in front of the camera. Move your index finger along the shape, from dot to dot. Stop if anything hurts.',
    'आराम से बैठिए। हाथ कैमरे के सामने रखिए। तर्जनी उँगली को आकार पर बिंदु से बिंदु तक ले जाइए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(level) {
    const shape = traceShapeFor(level);
    return {
      kind: 'trace',
      shape,
      shapeLabel: TRACE_SHAPES[shape].label,
      points: TRACE_SHAPES[shape].points.map((p) => ({ ...p })),
      closed: true,
      tolerance: Math.max(0.07, 0.1 - level * 0.001),
      instruction: loc(
        'Follow the shape with your index finger, from dot to dot.',
        'तर्जनी उँगली से आकार पर बिंदु से बिंदु तक जाइए।',
      ),
      prompt: loc('Trace the shape with your index finger.', 'उँगली से आकार बनाइए।'),
      skipLabel: loc('Skip for now', 'अभी छोड़िए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'motor' }),
};

/* ------------------------------ thumb touches ------------------------------- */

export type ThumbFinger = 'index' | 'middle' | 'ring' | 'pinky';

export interface ThumbRound {
  kind: 'thumb';
  targets: ThumbFinger[];
  holdS: number;
  instruction: Localized;
  prompt: Localized;
  skipLabel: Localized;
}

export const thumbTouches: GameDefinition<ThumbRound> = {
  id: 'thumb-touches',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Thumb Touches', 'अंगूठे से स्पर्श'),
  instructions: loc(
    'Sit comfortably. Hold one hand in front of the camera. Touch your thumb to each finger in order: index, middle, ring, then little finger. Open your hand between touches. Stop if anything hurts.',
    'आराम से बैठिए। एक हाथ कैमरे के सामने रखिए। अंगूठे से हर उँगली को क्रम से छुइए: तर्जनी, मध्यमा, अनामिका, फिर छोटी उँगली। हर स्पर्श के बीच हाथ खोलिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  createRound(level) {
    return {
      kind: 'thumb',
      targets: ['index', 'middle', 'ring', 'pinky'],
      holdS: Math.max(0.3, 0.6 - level * 0.015),
      instruction: loc(
        'Touch your thumb to each finger in order: index, middle, ring, then little finger.',
        'अंगूठे से हर उँगली को क्रम से छुइए: तर्जनी, मध्यमा, अनामिका, फिर छोटी उँगली।',
      ),
      prompt: loc('Touch your thumb to each finger, one by one.', 'अंगूठे से एक-एक कर हर उँगली छुइए।'),
      skipLabel: loc('Skip for now', 'अभी छोड़िए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'motor' }),
};

/* -------------------------------- sit to stand ------------------------------- */

export interface StandRound {
  kind: 'stand';
  reps: number;
  instruction: Localized;
  prompt: Localized;
  skipLabel: Localized;
}

export const sitToStand: GameDefinition<StandRound> = {
  id: 'sit-to-stand',
  domain: 'motor',
  inputs: ['camera', 'touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Stand and Sit', 'खड़े होइए और बैठिए'),
  instructions: loc(
    'Put a sturdy chair behind you. Sit down first. Keep your whole body in the camera view. Stand up slowly, then sit down again. Hold the chair if you need to. Stop if anything hurts. Stop if you feel dizzy.',
    'मज़बूत कुर्सी अपने पीछे रखिए। पहले बैठिए। पूरा शरीर कैमरे के सामने रखिए। धीरे-धीरे खड़े होइए, फिर बैठिए। ज़रूरत हो तो कुर्सी पकड़िए। कहीं दर्द हो तो रुक जाइए। चक्कर आएँ तो रुक जाइए।',
  ),
  createRound(level) {
    return {
      kind: 'stand',
      reps: level <= 10 ? 2 : 3,
      instruction: loc(
        'Sit on the chair first. Stand up slowly, then sit down again. Hold the chair if you need to.',
        'पहले कुर्सी पर बैठिए। धीरे-धीरे खड़े होइए, फिर बैठिए। ज़रूरत हो तो कुर्सी पकड़िए।',
      ),
      prompt: loc('Stand up slowly, then sit down again.', 'धीरे-धीरे खड़े होइए, फिर बैठिए।'),
      skipLabel: loc('Skip for now', 'अभी छोड़िए'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level), block: 'motor' }),
};
