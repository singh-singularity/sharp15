import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { GameDefinition, Localized } from '../types';

export interface ShoppingItem {
  id: string;
  emoji: string;
  label: Localized;
}

export interface ShoppingRound {
  kind: 'multi-select';
  list: ShoppingItem[];
  items: ShoppingItem[];
  correctIds: string[];
  showMs: number;
  distractionS: number;
  displayPrompt: Localized;
  prompt: Localized;
  distractionPrompt: Localized;
  readyLabel: Localized;
}

const SHOPPING: ShoppingItem[] = [
  { id: 'milk', emoji: '🥛', label: loc('Milk', 'दूध') },
  { id: 'bread', emoji: '🍞', label: loc('Bread', 'ब्रेड') },
  { id: 'eggs', emoji: '🥚', label: loc('Eggs', 'अंडे') },
  { id: 'tea', emoji: '🍵', label: loc('Tea', 'चाय') },
  { id: 'bananas', emoji: '🍌', label: loc('Bananas', 'केले') },
  { id: 'rice', emoji: '🍚', label: loc('Rice', 'चावल') },
  { id: 'apples', emoji: '🍎', label: loc('Apples', 'सेब') },
  { id: 'potatoes', emoji: '🥔', label: loc('Potatoes', 'आलू') },
  { id: 'onions', emoji: '🧅', label: loc('Onions', 'प्याज़') },
  { id: 'tomatoes', emoji: '🍅', label: loc('Tomatoes', 'टमाटर') },
  { id: 'lemons', emoji: '🍋', label: loc('Lemons', 'नींबू') },
  { id: 'carrots', emoji: '🥕', label: loc('Carrots', 'गाजर') },
  { id: 'sweets', emoji: '🍬', label: loc('Sweets', 'मिठाई') },
  { id: 'butter', emoji: '🧈', label: loc('Butter', 'मक्खन') },
  { id: 'dal', emoji: '🫘', label: loc('Dal', 'दाल') },
  { id: 'atta', emoji: '🌾', label: loc('Flour', 'आटा') },
  { id: 'paneer', emoji: '🧀', label: loc('Paneer', 'पनीर') },
  { id: 'chilli', emoji: '🌶️', label: loc('Green chilli', 'हरी मिर्च') },
  { id: 'coriander', emoji: '🌿', label: loc('Coriander', 'धनिया') },
  { id: 'jaggery', emoji: '🍯', label: loc('Jaggery', 'गुड़') },
  { id: 'curd', emoji: '🥣', label: loc('Curd', 'दही') },
];

/** 4 items at level 1 up to 9 items at level 16+. */
export function shoppingCountFor(level: number): number {
  return Math.min(9, 4 + Math.floor((level - 1) / 3));
}

export const DISTRACTION_SECONDS = 30;

export const shoppingList: GameDefinition<ShoppingRound> = {
  id: 'shopping-list',
  domain: 'memory',
  inputs: ['touch', 'voice'],
  levels: [1, 20],
  rounds: 2,
  fastMs: 15000,
  title: loc('Shopping List', 'बाज़ार की सूची'),
  instructions: loc(
    'A short list of things to buy appears. Remember it. Then wait for a short distraction. Then pick the things that were on the list.',
    'बाज़ार की छोटी सूची दिखेगी। उसे याद रखिए। फिर थोड़ी देर का ध्यान भटकाने वाला काम आएगा। फिर चुनिए कि सूची में क्या-क्या था।',
  ),
  createRound(level, rng) {
    const count = shoppingCountFor(level);
    const list = rng.sample(SHOPPING, count);
    const rest = SHOPPING.filter((item) => !list.some((l) => l.id === item.id));
    const distractors = rng.sample(rest, 2);
    return {
      kind: 'multi-select',
      list,
      items: rng.shuffle([...list, ...distractors]),
      correctIds: list.map((item) => item.id),
      showMs: 1200 + count * 800,
      distractionS: DISTRACTION_SECONDS,
      displayPrompt: loc('Remember these things from the market.', 'बाज़ार की ये चीज़ें याद रखिए।'),
      prompt: loc(
        'Which things were on the list? Tap all of them, then tap Done.',
        'सूची में कौन-सी चीज़ें थीं? सबको दबाइए, फिर “पूरा हुआ” दबाइए।',
      ),
      distractionPrompt: loc(
        'Now count slowly from 20 down to 0. Take your time.',
        'अब 20 से 0 तक धीरे-धीरे उल्टा गिनिए। आराम से।',
      ),
      readyLabel: loc('I am ready', 'मैं तैयार हूँ'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface TilesRound {
  kind: 'tiles';
  /** Grid is size × size. */
  size: number;
  /** Cell indices to tap, in order. */
  sequence: number[];
  playMs: number;
  gapMs: number;
  prompt: Localized;
  watchPrompt: Localized;
  doneLabel: Localized;
}

/** Light-the-tiles ladder: 3 tiles on 3×3 at first, 7 tiles on 5×5 at the top. */
export function tilesFor(level: number): { size: number; count: number } {
  if (level <= 4) return { size: 3, count: 3 };
  if (level <= 8) return { size: 3, count: 4 };
  if (level <= 12) return { size: 4, count: 5 };
  if (level <= 16) return { size: 4, count: 6 };
  return { size: 5, count: 7 };
}

export const lightTiles: GameDefinition<TilesRound> = {
  id: 'light-the-tiles',
  domain: 'memory',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 3,
  title: loc('Light the Tiles', 'टाइलें जलाइए'),
  instructions: loc(
    'Tiles light up one by one. Watch the order. Then tap the same tiles in the same order.',
    'टाइलें एक-एक कर जलती हैं। क्रम देखिए। फिर वही टाइलें उसी क्रम में दबाइए।',
  ),
  createRound(level, rng) {
    const { size, count } = tilesFor(level);
    const cells = Array.from({ length: size * size }, (_, i) => i);
    const sequence = rng.sample(cells, count);
    return {
      kind: 'tiles',
      size,
      sequence,
      playMs: Math.max(480, 900 - level * 18),
      gapMs: 190,
      prompt: loc('Tap the tiles in the same order.', 'वही टाइलें उसी क्रम में दबाइए।'),
      watchPrompt: loc('Watch the tiles light up.', 'देखिए कौन-सी टाइल जलती है।'),
      doneLabel: loc('Done', 'पूरा हुआ'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface BoardRound {
  kind: 'board';
  symbols: string[];
  pairs: number;
  parMoves: number;
  prompt: Localized;
}

const CARD_SYMBOLS = ['🌼', '🐘', '🪁', '🥥', '🦜', '🐟', '🌙', '🚲', '🪔', '⭐', '🍋', '🌸'];

export const cardPairs: GameDefinition<BoardRound> = {
  id: 'card-pairs',
  domain: 'memory',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 2,
  fastMs: 30000,
  title: loc('Card Pairs', 'एक जैसे कार्ड'),
  instructions: loc(
    'Two cards open at a time. Find two cards with the same picture.',
    'एक बार में दो कार्ड खुलते हैं। एक जैसी तस्वीर वाले दो कार्ड खोजिए।',
  ),
  createRound(level, rng) {
    const pairs = Math.min(7, 3 + Math.floor((level - 1) / 4));
    const chosen = rng.sample(CARD_SYMBOLS, pairs);
    return {
      kind: 'board',
      symbols: rng.shuffle([...chosen, ...chosen]),
      pairs,
      parMoves: pairs * 2 + 2,
      prompt: loc('Find the matching pairs.', 'एक जैसे जोड़े खोजिए।'),
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};
