import { spotTheMatch, quickTap } from './games/speed';
import { shoppingList, cardPairs, lightTiles } from './games/memory';
import { whatComesNext, rangoliRepeat } from './games/pattern';
import { oddOneOut, colourWord, findTheFruit } from './games/attention';
import { bazaarMaths, mentalMaths, sortByRule } from './games/logic';
import { mirrorImage, routeRecall } from './games/spatial';
import { nameItAloud, wordChain, categoryFluency, readAndRecall, wordJumble } from './games/language';
import { whichToneFirst, soundMatch, listenAnswer } from './games/hearing';
import {
  warmUp,
  mirrorThePose,
  answerWithFingers,
  handSwitch,
  traceShape,
  thumbTouches,
  sitToStand,
} from './games/motor';
import { tapInOrder } from './games/handEye';
import { dailyMix, levelCheck } from './games/dailyMix';
import { BANK_GAMES } from './questionBank';
import type { Domain, GameDefinition } from './types';

/** Every playable game, in one place. Add a new game here, nowhere else. */
export const ALL_GAMES: readonly GameDefinition<any>[] = [
  // one mixed daily game
  dailyMix,
  // first-session level check
  levelCheck,
  // ten question-bank games (used in the daily mix)
  ...BANK_GAMES,
  // speed and hand-eye
  spotTheMatch,
  quickTap,
  tapInOrder,
  // memory
  shoppingList,
  cardPairs,
  lightTiles,
  // pattern
  whatComesNext,
  rangoliRepeat,
  // attention
  oddOneOut,
  colourWord,
  findTheFruit,
  // logic
  bazaarMaths,
  mentalMaths,
  sortByRule,
  // spatial
  mirrorImage,
  routeRecall,
  // language
  nameItAloud,
  wordChain,
  categoryFluency,
  readAndRecall,
  wordJumble,
  // hearing
  whichToneFirst,
  soundMatch,
  listenAnswer,
  // motor
  warmUp,
  mirrorThePose,
  handSwitch,
  answerWithFingers,
  traceShape,
  thumbTouches,
  sitToStand,
];

export const GAME_BY_ID: ReadonlyMap<string, GameDefinition<any>> = new Map(
  ALL_GAMES.map((game) => [game.id, game]),
);

/**
 * The warm-up and the dual-task have their own session blocks, so they are not
 * in the three daily game slots. Hand games (mirror the pose, rabbit and gun)
 * can be picked as a normal game.
 */
const NON_SLOT_IDS = new Set(['daily-mix', 'level-check', 'warm-up', 'answer-with-fingers']);

export const SLOT_GAMES: readonly GameDefinition<any>[] = ALL_GAMES.filter(
  (game) => !NON_SLOT_IDS.has(game.id),
);

export function getGame(id: string): GameDefinition<any> {
  const game = GAME_BY_ID.get(id);
  if (!game) throw new Error(`Unknown game: ${id}`);
  return game;
}

export function gamesByDomain(domain: Domain): GameDefinition<any>[] {
  return ALL_GAMES.filter((game) => game.domain === domain);
}

export const GAME_IDS: string[] = ALL_GAMES.map((game) => game.id);
