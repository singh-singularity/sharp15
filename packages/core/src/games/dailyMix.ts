import { presetFor, round3, scoreTrials, trialEvents } from '../scoring';
import { loc } from '../types';
import { testNeed, vectorSummary } from '../vectors';
import type { AdaptiveOptions } from '../adaptive';
import type {
  AttemptRecord,
  DailyMixPicks,
  Domain,
  GameDefinition,
  Localized,
  Rng,
} from '../types';
import { quickTap, spotTheMatch } from './speed';
import { cardPairs, lightTiles, shoppingList } from './memory';
import { rangoliRepeat, whatComesNext } from './pattern';
import { colourWord, findTheFruit, oddOneOut } from './attention';
import { bazaarMaths, mentalMaths, sortByRule } from './logic';
import { mirrorImage, routeRecall } from './spatial';
import { readAndRecall, wordJumble } from './language';
import { listenAnswer, soundMatch, whichToneFirst } from './hearing';
import {
  answerWithFingers,
  handSwitch,
  mirrorThePose,
  sitToStand,
  thumbTouches,
  traceShape,
  warmUp,
} from './motor';

/** One game with the number of questions asked in a row on a daily session. */
interface MixSlot {
  game: GameDefinition<any>;
  questions: number;
  /** Fixed inner trial for games like the arm raise (warm-up trial 6). */
  trial?: number;
}

/**
 * Thinking skill areas and the games that can stand for each on a given day.
 * Each day picks one game per area and asks its questions in a row.
 */
const THINKING_POOLS: ReadonlyArray<{ domain: Domain; slots: readonly MixSlot[] }> = [
  {
    domain: 'speed',
    slots: [
      { game: spotTheMatch, questions: 3 },
      { game: quickTap, questions: 3 },
    ],
  },
  {
    domain: 'logic',
    slots: [
      { game: mentalMaths, questions: 3 },
      { game: bazaarMaths, questions: 2 },
      { game: sortByRule, questions: 3 },
    ],
  },
  {
    domain: 'memory',
    slots: [
      { game: lightTiles, questions: 3 },
      { game: cardPairs, questions: 1 },
      { game: shoppingList, questions: 1 },
    ],
  },
  {
    domain: 'language',
    slots: [
      { game: wordJumble, questions: 2 },
      { game: readAndRecall, questions: 2 },
    ],
  },
  {
    domain: 'attention',
    slots: [
      { game: findTheFruit, questions: 3 },
      { game: colourWord, questions: 3 },
      { game: oddOneOut, questions: 3 },
    ],
  },
  {
    domain: 'pattern',
    slots: [
      { game: whatComesNext, questions: 3 },
      { game: rangoliRepeat, questions: 2 },
    ],
  },
  {
    domain: 'spatial',
    slots: [
      { game: routeRecall, questions: 2 },
      { game: mirrorImage, questions: 3 },
    ],
  },
  {
    domain: 'hearing',
    slots: [
      { game: listenAnswer, questions: 2 },
      { game: whichToneFirst, questions: 2 },
      { game: soundMatch, questions: 2 },
    ],
  },
];

/** The seven camera exercises. Four of them rotate into each daily session. */
const CAMERA_SLOTS: readonly MixSlot[] = [
  { game: mirrorThePose, questions: 1 },
  { game: traceShape, questions: 1 },
  { game: handSwitch, questions: 1 },
  { game: warmUp, questions: 1, trial: 6 },
  { game: answerWithFingers, questions: 1 },
  { game: thumbTouches, questions: 1 },
  { game: sitToStand, questions: 1 },
];

export const DAILY_MIX_CAMERA_ROUNDS = 4;

/** Skill areas covered by the daily mix, in the order they first appear. */
export const DAILY_MIX_DOMAINS: readonly Domain[] = [
  'speed',
  'logic',
  'motor',
  'memory',
  'language',
  'attention',
  'pattern',
  'spatial',
  'hearing',
];

export interface MixMeta {
  gameId: string;
  domain: Domain;
  title: Localized;
}

/** One round to play: a game and the question number inside that game's set. */
export interface MixRoundSpec {
  game: GameDefinition<any>;
  innerTrial: number;
}

function pickIndex(variant: number, offset: number, length: number): number {
  return (((variant + offset) % length) + length) % length;
}

/**
 * The rounds for one daily session. Each thinking skill area gets one game and
 * 1–3 questions in a row. After every second skill area comes one camera
 * round. `variant` rotates the games, the question sets and the camera rounds,
 * so each day feels new, while the same variant always gives the same session.
 */
export function dailyMixSchedule(variant: number, picks?: DailyMixPicks): MixRoundSpec[] {
  const v = Math.abs(Math.trunc(variant));
  const blocks: MixRoundSpec[][] = THINKING_POOLS.map((pool, areaIndex) => {
    const wanted = picks?.thinking?.[pool.domain];
    const chosen = wanted ? pool.slots.find((s) => s.game.id === wanted) : undefined;
    const slot = chosen ?? pool.slots[pickIndex(v, areaIndex, pool.slots.length)]!;
    return Array.from({ length: slot.questions }, (_, q) => ({
      game: slot.game,
      innerTrial: slot.trial ?? q,
    }));
  });
  const rotated: MixRoundSpec[] = Array.from({ length: DAILY_MIX_CAMERA_ROUNDS }, (_, i) => {
    const slot = CAMERA_SLOTS[pickIndex(v, i * 2, CAMERA_SLOTS.length)]!;
    return { game: slot.game, innerTrial: slot.trial ?? 0 };
  });
  let cameras = rotated;
  if (picks?.cameras && picks.cameras.length > 0) {
    // Use the picked camera exercises first; fill any gaps from the rotation.
    const seen = new Set<string>();
    const chosen: MixRoundSpec[] = [];
    for (const id of picks.cameras) {
      if (seen.has(id)) continue;
      const slot = CAMERA_SLOTS.find((s) => s.game.id === id);
      if (!slot) continue;
      seen.add(id);
      chosen.push({ game: slot.game, innerTrial: slot.trial ?? 0 });
      if (chosen.length === DAILY_MIX_CAMERA_ROUNDS) break;
    }
    const fill = rotated.filter((r) => !seen.has(r.game.id));
    cameras = [...chosen, ...fill].slice(0, DAILY_MIX_CAMERA_ROUNDS);
  }
  const rounds: MixRoundSpec[] = [];
  blocks.forEach((block, i) => {
    rounds.push(...block);
    // A camera round after every second thinking block keeps the body moving.
    if (i % 2 === 1) rounds.push(cameras[Math.floor(i / 2)]!);
  });
  return rounds;
}

/**
 * The recommender's picks for one Daily Mix: in each thinking skill area the
 * game that needs practice most (weak score or not played for a while), and
 * the four camera exercises with the highest need. Ties rotate with `variant`.
 */
export function recommendPicks(
  attempts: readonly AttemptRecord[],
  now: Date,
  variant: number,
): DailyMixPicks {
  const summary = vectorSummary(attempts, now);
  const v = Math.abs(Math.trunc(variant));
  const thinking: Partial<Record<Domain, string>> = {};
  for (const pool of THINKING_POOLS) {
    let best: MixSlot | null = null;
    let bestScore = -1;
    pool.slots.forEach((slot, i) => {
      const tie = (((v + i) % pool.slots.length) + pool.slots.length) % pool.slots.length;
      const score = testNeed(summary, slot.game.id) + tie * 0.0001;
      if (score > bestScore) {
        bestScore = score;
        best = slot;
      }
    });
    thinking[pool.domain] = (best as MixSlot | null)!.game.id;
  }
  const cameras = CAMERA_SLOTS.map((slot, i) => {
    const tie = (((v + i) % CAMERA_SLOTS.length) + CAMERA_SLOTS.length) % CAMERA_SLOTS.length;
    return { id: slot.game.id, score: testNeed(summary, slot.game.id) + tie * 0.0001 };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, DAILY_MIX_CAMERA_ROUNDS)
    .map((c) => c.id);
  return { thinking, cameras };
}

export const LEVEL_CHECK_TRIALS = 3;
/** Every skill area starts here on the first session. */
export const LEVEL_CHECK_START = 7;
/** Hand-shape camera rounds in the first session, so it shows the camera too. */
export const LEVEL_CHECK_CAMERA_ROUNDS = 4;

/**
 * The first-ever session: five questions for each thinking skill area. Each
 * area climbs two levels per correct answer and drops one level per miss, so
 * five questions find a fair starting level for that area.
 */
const LEVEL_CHECK_SLOTS: readonly MixSlot[] = [
  { game: spotTheMatch, questions: LEVEL_CHECK_TRIALS },
  { game: mentalMaths, questions: LEVEL_CHECK_TRIALS },
  { game: lightTiles, questions: LEVEL_CHECK_TRIALS },
  { game: wordJumble, questions: LEVEL_CHECK_TRIALS },
  { game: findTheFruit, questions: LEVEL_CHECK_TRIALS },
  { game: whatComesNext, questions: LEVEL_CHECK_TRIALS },
  { game: routeRecall, questions: LEVEL_CHECK_TRIALS },
  { game: listenAnswer, questions: LEVEL_CHECK_TRIALS },
];

/** Hand-only camera exercises for the first session (no standing needed). */
const LEVEL_CHECK_CAMERA_SLOTS: readonly MixSlot[] = [
  { game: mirrorThePose, questions: 1 },
  { game: traceShape, questions: 1 },
  { game: handSwitch, questions: 1 },
  { game: thumbTouches, questions: 1 },
];

/**
 * Level check rounds take turns across the eight thinking skill areas, three
 * questions each. One hand camera round comes in after every six thinking
 * rounds, so the first session also shows the hand games.
 */
function levelCheckSchedule(): MixRoundSpec[] {
  const thinking: MixRoundSpec[] = [];
  for (let q = 0; q < LEVEL_CHECK_TRIALS; q++) {
    for (const slot of LEVEL_CHECK_SLOTS) {
      thinking.push({ game: slot.game, innerTrial: slot.trial ?? q });
    }
  }
  const out: MixRoundSpec[] = [];
  const every = Math.floor(thinking.length / LEVEL_CHECK_CAMERA_ROUNDS);
  let camera = 0;
  thinking.forEach((spec, i) => {
    out.push(spec);
    if ((i + 1) % every === 0 && camera < LEVEL_CHECK_CAMERA_ROUNDS) {
      const slot = LEVEL_CHECK_CAMERA_SLOTS[camera]!;
      out.push({ game: slot.game, innerTrial: slot.trial ?? 0 });
      camera += 1;
    }
  });
  return out;
}

interface ScoredMixConfig {
  id: string;
  title: Localized;
  instructions: Localized;
  inputs: GameDefinition<any>['inputs'];
  schedule: readonly MixRoundSpec[];
  ladder?: Partial<AdaptiveOptions>;
}

/**
 * Builds a mixed game from a fixed list of rounds. Each round carries `mix`
 * metadata, and scoring keeps a separate result and level per skill area.
 */
function scoredMix(config: ScoredMixConfig): GameDefinition<any> {
  const { schedule } = config;
  return {
    id: config.id,
    // A placeholder domain so the game contract stays simple. History uses the
    // per-domain breakdown in `extra.byDomain` instead.
    domain: 'attention',
    inputs: config.inputs,
    levels: [1, 20],
    rounds: schedule.length,
    ladder: config.ladder,
    title: config.title,
    instructions: config.instructions,
    domainAt(trial: number): Domain {
      return schedule[trial % schedule.length]!.game.domain;
    },
    createRound(level: number, rng: Rng, trial: number) {
      const spec = schedule[trial % schedule.length]!;
      const round = spec.game.createRound(level, rng, spec.innerTrial);
      const mix: MixMeta = {
        gameId: spec.game.id,
        domain: spec.game.domain,
        title: spec.game.title,
      };
      return { ...round, mix };
    },
    score(events, meta) {
      const byDomain: Record<
        string,
        {
          accuracy: number;
          reactionMs: number;
          trials: number;
          correct: number;
          level: number;
          tests: Record<string, { trials: number; correct: number; accuracy: number; level: number }>;
        }
      > = {};
      for (const event of trialEvents(events)) {
        const domain = event.extra?.mixDomain as Domain | undefined;
        if (!domain) continue;
        const cur = byDomain[domain] ?? {
          accuracy: 0,
          reactionMs: 0,
          trials: 0,
          correct: 0,
          level: meta.level,
          tests: {},
        };
        cur.trials += 1;
        if (event.correct === true) {
          cur.correct += 1;
          if (typeof event.reactionMs === 'number' && event.reactionMs > 0) {
            cur.reactionMs =
              (cur.reactionMs * (cur.correct - 1) + event.reactionMs) / cur.correct;
          }
        }
        const gameId = event.extra?.mixGame as string | undefined;
        if (gameId) {
          const test = cur.tests[gameId] ?? { trials: 0, correct: 0, accuracy: 0, level: meta.level };
          test.trials += 1;
          if (event.correct === true) test.correct += 1;
          cur.tests[gameId] = test;
        }
        byDomain[domain] = cur;
      }
      for (const [domain, stats] of Object.entries(byDomain)) {
        stats.accuracy =
          stats.trials === 0 ? 0 : Math.round((stats.correct / stats.trials) * 1000) / 1000;
        stats.reactionMs = round3(stats.reactionMs);
        stats.level = meta.levels?.[domain as Domain] ?? meta.level;
        // Per-game detail inside the skill area, used by the vector scores and
        // the next-day recommender.
        for (const test of Object.values(stats.tests)) {
          test.accuracy =
            test.trials === 0 ? 0 : Math.round((test.correct / test.trials) * 1000) / 1000;
          test.level = stats.level;
        }
      }
      const levels = Object.values(byDomain).map((stats) => stats.level);
      // The overall attempt level is the mean of the skill levels that were played.
      const overallLevel =
        meta.levels && levels.length > 0
          ? Math.round(levels.reduce((sum, value) => sum + value, 0) / levels.length)
          : meta.level;
      const base = scoreTrials(events, overallLevel, {
        preset: presetFor(overallLevel),
        mixed: true,
      });
      return { ...base, extra: { ...(base.extra ?? {}), byDomain } };
    },
  };
}

/**
 * One daily session for a given variant. Each skill area keeps its own
 * adaptive ladder, so a good maths answer does not make a memory round harder.
 */
export function makeDailyMix(variant: number, picks?: DailyMixPicks): GameDefinition<any> {
  return scoredMix({
    id: 'daily-mix',
    schedule: dailyMixSchedule(variant, picks),
    inputs: ['touch', 'voice', 'camera', 'audio'],
    title: loc('Daily Mix', 'डेली मिक्स'),
    instructions: loc(
      'One mixed session: memory, speed, words, numbers, patterns, listening, hand shapes, finger tracing and sit-to-stand on camera. Each game asks a few questions in a row. Move slowly. Use a sturdy chair for standing. Stop if anything hurts.',
      'एक मिला-जुला सत्र: याददाश्त, रफ़्तार, शब्द, हिसाब, पैटर्न, सुनना, कैमरे पर हाथ की मुद्रा, उँगली से आकार बनाना और कुर्सी से खड़े होना। हर खेल में एक के बाद एक कुछ सवाल आते हैं। धीरे-धीरे कीजिए। खड़े होने के लिए मज़बूत कुर्सी रखिए। कहीं दर्द हो तो रुक जाइए।',
    ),
  });
}

/** The default Daily Mix (variant 0), also used by the game registry and tests. */
export const dailyMix: GameDefinition<any> = makeDailyMix(0);

/**
 * First-ever session: five questions in each thinking skill area, from easy
 * to hard, so each area gets its own fair level for the Daily Mix.
 */
export const levelCheck: GameDefinition<any> = scoredMix({
  id: 'level-check',
  schedule: levelCheckSchedule(),
  inputs: ['touch', 'voice', 'audio', 'camera'],
  ladder: { upStreak: 1, downStreak: 1, fastBonus: 1, upStep: 2, downStep: 1, min: 1, max: 20 },
  title: loc('Find your level', 'अपना स्तर जानिए'),
  instructions: loc(
    'Your first session finds your level. You get three questions for each skill and a few hand shapes on camera. Each one gets harder when you do well, so tomorrow’s session fits you. Take your time. Stop if anything hurts.',
    'आपका पहला सत्र आपका स्तर तय करता है। हर कौशल के लिए तीन सवाल और कैमरे पर कुछ हाथ की मुद्राएँ मिलेंगी। अच्छा करने पर सवाल कठिन होते जाएँगे, ताकि कल का सत्र आपके लायक हो। आराम से कीजिए। कहीं दर्द हो तो रुक जाइए।',
  ),
});
