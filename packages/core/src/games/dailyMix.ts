import { presetFor, round3, scoreTrials, trialEvents } from '../scoring';
import { loc } from '../types';
import { testNeed, vectorSummary } from '../vectors';
import {
  BANK_GAME_BY_ID,
  BANK_LEVELS,
  BANK_TYPES,
  BANK_VARIANTS,
  bankQuestion,
  bankType,
  type BankTypeId,
} from '../questionBank';

function bankSlot(id: string, questions = 3): MixSlot {
  const game = BANK_GAME_BY_ID.get(id);
  if (!game) throw new Error(`Missing bank game: ${id}`);
  return { game, questions };
}
import type { AdaptiveOptions } from '../adaptive';
import type {
  AttemptRecord,
  DailyMixPicks,
  Domain,
  GameDefinition,
  GameEvent,
  Localized,
  Rng,
  ScoreMeta,
} from '../types';
import { spotTheMatch } from './speed';
import { tapInOrder } from './handEye';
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
      { game: spotTheMatch, questions: 6 },
      bankSlot('bank-tile-count', 6),
    ],
  },
  {
    domain: 'logic',
    slots: [
      { game: mentalMaths, questions: 5 },
      { game: bazaarMaths, questions: 4 },
      { game: sortByRule, questions: 4 },
      bankSlot('bank-quick-maths', 6),
      bankSlot('bank-missing-number', 6),
    ],
  },
  {
    domain: 'memory',
    slots: [
      { game: lightTiles, questions: 4 },
      { game: cardPairs, questions: 1 },
      { game: shoppingList, questions: 1 },
      bankSlot('bank-number-recall', 6),
    ],
  },
  {
    domain: 'language',
    slots: [
      { game: wordJumble, questions: 4 },
      { game: readAndRecall, questions: 3 },
      bankSlot('bank-opposites', 6),
    ],
  },
  {
    domain: 'attention',
    slots: [
      { game: findTheFruit, questions: 5 },
      { game: colourWord, questions: 6 },
      { game: oddOneOut, questions: 5 },
      { game: tapInOrder, questions: 6 },
      bankSlot('bank-odd-emoji', 6),
    ],
  },
  {
    domain: 'pattern',
    slots: [
      { game: whatComesNext, questions: 5 },
      { game: rangoliRepeat, questions: 3 },
      bankSlot('bank-number-series', 6),
      bankSlot('bank-symbol-pattern', 6),
    ],
  },
  {
    domain: 'spatial',
    slots: [
      { game: routeRecall, questions: 3 },
      { game: mirrorImage, questions: 4 },
      bankSlot('bank-mirror-shape', 6),
    ],
  },
  {
    domain: 'hearing',
    slots: [
      { game: listenAnswer, questions: 4 },
      { game: whichToneFirst, questions: 4 },
      { game: soundMatch, questions: 4 },
      bankSlot('bank-listen-maths', 6),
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

export const DAILY_MIX_CAMERA_ROUNDS = 6;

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
    const wantedIdx = wanted ? pool.slots.findIndex((s) => s.game.id === wanted) : -1;
    const primaryIdx = wantedIdx >= 0 ? wantedIdx : pickIndex(v, areaIndex, pool.slots.length);
    const chosenSlots: MixSlot[] = [pool.slots[primaryIdx]!];
    // Two different games per skill area each day, so a session shows many
    // more game types and runs longer (about 15 minutes).
    if (pool.slots.length > 1) {
      const step = 1 + (v % (pool.slots.length - 1));
      const secondIdx = (primaryIdx + step) % pool.slots.length;
      chosenSlots.push(pool.slots[secondIdx]!);
    }
    return chosenSlots.flatMap((slot) =>
      Array.from({ length: slot.questions }, (_, q) => ({
        game: slot.game,
        innerTrial: slot.trial ?? q,
      })),
    );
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
  // Spread the six camera rounds through the session so the body moves often.
  const cameraBlocks = new Set([0, 1, 3, 4, 6, 7]);
  let cameraIndex = 0;
  blocks.forEach((block, i) => {
    rounds.push(...block);
    if (cameraBlocks.has(i) && cameras[cameraIndex]) {
      rounds.push(cameras[cameraIndex]!);
      cameraIndex += 1;
    }
  });
  // Any camera rounds left over (for example a short pool) go at the end.
  while (cameraIndex < cameras.length) {
    rounds.push(cameras[cameraIndex]!);
    cameraIndex += 1;
  }
  return rounds;
}

/**
 * The recommender's picks for one Daily Mix: in each thinking skill area the
 * game that needs practice most (weak score or not played for a while), and
 * the six camera exercises with the highest need. Ties rotate with `variant`.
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

/** Questions asked for each of the ten question types in the first test. */
export const LEVEL_CHECK_PER_TYPE = 10;
/** 10 question types × 10 questions = 100 questions in the first test. */
export const LEVEL_CHECK_QUESTIONS = BANK_TYPES.length * LEVEL_CHECK_PER_TYPE;
/** Hand-shape camera rounds in the first session, so it shows the camera too. */
export const LEVEL_CHECK_CAMERA_ROUNDS = 4;
/** Older name kept so existing imports still work. */
export const LEVEL_CHECK_TRIALS = LEVEL_CHECK_PER_TYPE;
/** Skill-area ladders for the first test start here (middle of 1–20). */
export const LEVEL_CHECK_START = 10;
/** Every question type starts at level 5 of 10 on the first test. */
export const FIRST_TEST_START_LEVEL = 5;

type CheckEntry =
  | { kind: 'bank'; typeId: BankTypeId; domain: Domain; title: Localized }
  | { kind: 'camera'; game: GameDefinition<any>; innerTrial: number };

/** Hand-only camera exercises for the first session (no standing needed). */
const LEVEL_CHECK_CAMERA_SLOTS: readonly MixSlot[] = [
  { game: mirrorThePose, questions: 1 },
  { game: traceShape, questions: 1 },
  { game: handSwitch, questions: 1 },
  { game: thumbTouches, questions: 1 },
];

/**
 * First-test rounds take turns across the ten question types, ten questions
 * each (100 questions). One hand camera round comes in after every 25 thinking
 * rounds, so the first session also shows the hand games: 104 rounds in all.
 */
function levelCheckSchedule(): CheckEntry[] {
  const thinking: CheckEntry[] = [];
  for (let q = 0; q < LEVEL_CHECK_PER_TYPE; q++) {
    for (const type of BANK_TYPES) {
      thinking.push({ kind: 'bank', typeId: type.id, domain: type.domain, title: type.title });
    }
  }
  const out: CheckEntry[] = [];
  const every = Math.floor(thinking.length / LEVEL_CHECK_CAMERA_ROUNDS);
  let camera = 0;
  thinking.forEach((entry, i) => {
    out.push(entry);
    if ((i + 1) % every === 0 && camera < LEVEL_CHECK_CAMERA_ROUNDS) {
      const slot = LEVEL_CHECK_CAMERA_SLOTS[camera]!;
      out.push({ kind: 'camera', game: slot.game, innerTrial: slot.trial ?? 0 });
      camera += 1;
    }
  });
  return out;
}

const LEVEL_CHECK_ENTRIES = levelCheckSchedule();

interface TypeAdaptState {
  level: number;
}

const levelCheckState = new Map<BankTypeId, TypeAdaptState>();

function resetLevelCheckState(): void {
  levelCheckState.clear();
}

function typeState(typeId: BankTypeId): TypeAdaptState {
  let state = levelCheckState.get(typeId);
  if (!state) {
    state = { level: FIRST_TEST_START_LEVEL };
    levelCheckState.set(typeId, state);
  }
  return state;
}

/**
 * Live adaptation for one question type, using both accuracy and speed:
 * - quick right answer (under 3–5 seconds): +3 levels at once
 * - slower right answer: +1 level
 * - wrong answer: -1 level
 * Other question types keep their own level.
 */
function recordTypeAnswer(typeId: BankTypeId, correct: boolean, reactionMs?: number): void {
  const state = typeState(typeId);
  if (!correct) {
    state.level = Math.max(1, state.level - 1);
    return;
  }
  const fast =
    typeof reactionMs === 'number' && reactionMs > 0 && reactionMs <= bankType(typeId).fastMs;
  state.level = Math.min(BANK_LEVELS, state.level + (fast ? 3 : 1));
}

function checkDomainAt(trial: number): Domain {
  const entry = LEVEL_CHECK_ENTRIES[trial % LEVEL_CHECK_ENTRIES.length]!;
  return entry.kind === 'bank' ? entry.domain : 'motor';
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
    score: scoreMixed,
  };
}

/** Shared scorer for mixed games: one result and level for each skill area. */
function scoreMixed(events: GameEvent[], meta: ScoreMeta) {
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
        cur.reactionMs = (cur.reactionMs * (cur.correct - 1) + event.reactionMs) / cur.correct;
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
      'A longer mixed session, about 15 minutes: memory, speed, hand-eye scanning, words, numbers, patterns, listening, hand shapes, finger tracing and sit-to-stand on camera. Each skill area brings two different games, with several questions in a row. Move slowly. Use a sturdy chair for standing. Stop if anything hurts.',
      'लगभग 15 मिनट का लंबा मिला-जुला सत्र: याददाश्त, रफ़्तार, आँख-हाथ से खोजना, शब्द, हिसाब, पैटर्न, सुनना, कैमरे पर हाथ की मुद्रा, उँगली से आकार बनाना और कुर्सी से खड़े होना। हर कौशल क्षेत्र में दो अलग खेल आते हैं, हर खेल में एक के बाद एक कई सवाल। धीरे-धीरे कीजिए। खड़े होने के लिए मज़बूत कुर्सी रखिए। कहीं दर्द हो तो रुक जाइए।',
    ),
  });
}

/** The default Daily Mix (variant 0), also used by the game registry and tests. */
export const dailyMix: GameDefinition<any> = makeDailyMix(0);

/**
 * First-ever session: 100 questions across ten question types from the
 * 100,000-question bank, plus four hand rounds on camera (104 rounds). Each
 * type adapts after every answer: a quick right answer jumps that type three
 * levels, a slower right answer raises it by one, and a miss lowers it by one.
 * The next round of that type is then built at its new level.
 */
export const levelCheck: GameDefinition<any> = {
  id: 'level-check',
  domain: 'attention',
  inputs: ['touch', 'voice', 'audio', 'camera'],
  levels: [1, 20],
  rounds: LEVEL_CHECK_ENTRIES.length,
  ladder: { upStreak: 1, downStreak: 1, fastBonus: 1, upStep: 1, downStep: 1, min: 1, max: 20 },
  title: loc('Find your level', 'अपना स्तर जानिए'),
  instructions: loc(
    'Your first session is a longer level check: 100 questions across ten question types, plus four hand shapes on camera. Each answer changes the next question for that type. A quick right answer (under 3 to 5 seconds) jumps three levels to a harder question, a slower right answer moves up one, and a miss makes it easier. Take your time. Stop if anything hurts.',
    'आपका पहला सत्र एक लंबा स्तर परीक्षण है: दस तरह के सवालों के 100 सवाल और कैमरे पर चार हाथ की मुद्राएँ। हर जवाब उसी तरह के अगले सवाल को बदलता है। 3 से 5 सेकंड में जल्दी सही जवाब से तीन स्तर ऊपर कठिन सवाल, धीमे सही जवाब से एक स्तर ऊपर, और गलत जवाब से आसान। आराम से कीजिए। कहीं दर्द हो तो रुक जाइए।',
  ),
  domainAt: checkDomainAt,
  createRound(_level, rng, trial) {
    if (trial === 0) resetLevelCheckState();
    const entry = LEVEL_CHECK_ENTRIES[trial % LEVEL_CHECK_ENTRIES.length]!;
    if (entry.kind === 'camera') {
      const round = entry.game.createRound(LEVEL_CHECK_START, rng, entry.innerTrial);
      const mix: MixMeta = { gameId: entry.game.id, domain: 'motor', title: entry.game.title };
      return { ...round, mix };
    }
    const state = typeState(entry.typeId);
    // Variant comes from the round's own random stream and the trial number,
    // so replays are identical and consecutive questions of one type differ.
    const variant = (rng.int(0, BANK_VARIANTS - 1) + trial * 97) % BANK_VARIANTS;
    const q = bankQuestion(entry.typeId, state.level, variant);
    const mix: MixMeta = { gameId: entry.typeId, domain: entry.domain, title: entry.title };
    return {
      ...q,
      mix,
      bank: { typeId: entry.typeId, level: state.level, variant, id: q.id },
    };
  },
  onAnswer(trial, correct, reactionMs) {
    const entry = LEVEL_CHECK_ENTRIES[trial % LEVEL_CHECK_ENTRIES.length]!;
    if (entry.kind !== 'bank') return;
    recordTypeAnswer(entry.typeId, correct, reactionMs);
  },
  score(events, meta) {
    const base = scoreMixed(events, meta);
    // Final level for each question type, so the result screen can show them.
    const typeLevels: Record<string, number> = {};
    for (const [typeId, state] of levelCheckState) typeLevels[typeId] = state.level;
    // The first test measures each type on the bank's 1–10 scale. The skill
    // ladder and History use the 1–20 scale, where a bank level L is ladder
    // level 2L (the Daily Mix maps 1–20 back to 1–10). Save the measured
    // levels so the next session starts at the levels shown on the recap.
    const byDomain = base.extra?.byDomain as
      | Record<
          string,
          {
            level: number;
            tests: Record<string, { level: number }>;
          }
        >
      | undefined;
    if (byDomain) {
      for (const stats of Object.values(byDomain)) {
        const ladderLevels: number[] = [];
        for (const [testId, test] of Object.entries(stats.tests)) {
          const measured = typeLevels[testId];
          if (typeof measured !== 'number') continue;
          test.level = Math.min(20, Math.max(1, measured * 2));
          ladderLevels.push(test.level);
        }
        if (ladderLevels.length > 0) {
          stats.level = Math.round(
            ladderLevels.reduce((sum, value) => sum + value, 0) / ladderLevels.length,
          );
        }
      }
    }
    return { ...base, extra: { ...(base.extra ?? {}), typeLevels, ...(byDomain ? { byDomain } : {}) } };
  },
};
