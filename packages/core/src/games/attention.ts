import { mean, presetFor, round3, scoreTrials, trialEvents } from '../scoring';
import { loc } from '../types';
import type { ChoiceRound, GameDefinition, Localized } from '../types';
import { makeChoice, option } from './util';

export interface NamedItem {
  emoji: string;
  label: Localized;
}

const GROUPS: Array<{ key: string; items: NamedItem[] }> = [
  {
    key: 'fruits',
    items: [
      { emoji: '🍎', label: loc('Apple', 'सेब') },
      { emoji: '🍌', label: loc('Banana', 'केला') },
      { emoji: '🥭', label: loc('Mango', 'आम') },
      { emoji: '🍇', label: loc('Grapes', 'अंगूर') },
      { emoji: '🍊', label: loc('Orange', 'संतरा') },
    ],
  },
  {
    key: 'animals',
    items: [
      { emoji: '🐘', label: loc('Elephant', 'हाथी') },
      { emoji: '🐕', label: loc('Dog', 'कुत्ता') },
      { emoji: '🐈', label: loc('Cat', 'बिल्ली') },
      { emoji: '🐄', label: loc('Cow', 'गाय') },
      { emoji: '🦜', label: loc('Parrot', 'तोता') },
    ],
  },
  {
    key: 'vehicles',
    items: [
      { emoji: '🚲', label: loc('Bicycle', 'साइकिल') },
      { emoji: '🚌', label: loc('Bus', 'बस') },
      { emoji: '🚂', label: loc('Train', 'रेलगाड़ी') },
      { emoji: '🛺', label: loc('Auto', 'ऑटो') },
      { emoji: '🚗', label: loc('Car', 'कार') },
    ],
  },
  {
    key: 'kitchen',
    items: [
      { emoji: '🥄', label: loc('Spoon', 'चम्मच') },
      { emoji: '🫖', label: loc('Teapot', 'चायदानी') },
      { emoji: '🍽️', label: loc('Plate', 'थाली') },
      { emoji: '🥛', label: loc('Glass', 'गिलास') },
      { emoji: '🍲', label: loc('Pot', 'बर्तन') },
    ],
  },
];

const COLOUR_CIRCLES: NamedItem[] = [
  { emoji: '🔴', label: loc('colour', 'रंग') },
  { emoji: '🔵', label: loc('colour', 'रंग') },
  { emoji: '🟢', label: loc('colour', 'रंग') },
  { emoji: '🟡', label: loc('colour', 'रंग') },
  { emoji: '🟣', label: loc('colour', 'रंग') },
  { emoji: '🟠', label: loc('colour', 'रंग') },
];

const POSITION_LABELS: Localized[] = [
  loc('First picture', 'पहली तस्वीर'),
  loc('Second picture', 'दूसरी तस्वीर'),
  loc('Third picture', 'तीसरी तस्वीर'),
  loc('Fourth picture', 'चौथी तस्वीर'),
];

export const oddOneOut: GameDefinition<ChoiceRound> = {
  id: 'odd-one-out',
  domain: 'attention',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 8,
  title: loc('Odd One Out', 'अलग वाला चुनिए'),
  instructions: loc(
    'Four pictures appear. Three are alike in one way. One is different. Choose the different one.',
    'चार तस्वीरें दिखती हैं। तीन किसी तरह एक जैसी हैं। एक अलग है। अलग वाली चुनिए।',
  ),
  createRound(level, rng) {
    const useColour = level >= 8 && (level >= 15 ? rng.chance(0.5) : true);
    if (useColour) {
      const [main, odd] = rng.sample(COLOUR_CIRCLES, 2) as [NamedItem, NamedItem];
      const others = rng.sample(
        COLOUR_CIRCLES.filter((c) => c.emoji !== main.emoji && c.emoji !== odd.emoji),
        3,
      );
      const entries = rng.shuffle([
        { item: odd, odd: true },
        ...others.map((item) => ({ item, odd: false })),
      ]);
      return makeChoice(
        loc('Which one does not belong?', 'इनमें से अलग कौन है?'),
        entries.map((e, i) => option(POSITION_LABELS[i]!, e.item.emoji)),
        entries.findIndex((e) => e.odd),
      );
    }
    const groups = rng.sample(GROUPS, 2);
    const main = groups[0]!.items;
    const other = groups[1]!.items;
    const three = rng.sample(main, 3) as NamedItem[];
    const odd = rng.pick(other);
    const entries = rng.shuffle([
      { item: odd, odd: true },
      ...three.map((item) => ({ item, odd: false })),
    ]);
    return makeChoice(
      loc('Which one does not belong?', 'इनमें से अलग कौन है?'),
      entries.map((e) => option(e.item.label, e.item.emoji)),
      entries.findIndex((e) => e.odd),
    );
  },
  asChoice: (round) => round,
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface FindItem {
  emoji: string;
  label: Localized;
}

export interface FindRound {
  kind: 'find';
  items: FindItem[];
  correctIndex: number;
  answer: FindItem;
  prompt: Localized;
  columns: number;
  rule: 'mango' | 'not-orange' | 'red' | 'round';
}

const FIND_MANGO: FindItem = { emoji: '🥭', label: loc('Mango', 'आम') };
const FIND_ORANGE: FindItem = { emoji: '🍊', label: loc('Orange', 'संतरा') };
const FIND_FRUITS: FindItem[] = [
  FIND_MANGO,
  FIND_ORANGE,
  { emoji: '🍌', label: loc('Banana', 'केला') },
  { emoji: '🍎', label: loc('Apple', 'सेब') },
  { emoji: '🍇', label: loc('Grapes', 'अंगूर') },
  { emoji: '🍓', label: loc('Berry', 'बेरी') },
  { emoji: '🍉', label: loc('Melon', 'तरबूज़') },
  { emoji: '🍐', label: loc('Pear', 'नाशपाती') },
];
const FIND_OTHER: FindItem[] = [
  { emoji: '🥕', label: loc('Carrot', 'गाजर') },
  { emoji: '🍆', label: loc('Brinjal', 'बैंगन') },
  { emoji: '🥔', label: loc('Potato', 'आलू') },
  { emoji: '🧅', label: loc('Onion', 'प्याज़') },
  { emoji: '🏀', label: loc('Ball', 'गेंद') },
  { emoji: '🪑', label: loc('Chair', 'कुर्सी') },
  { emoji: '📖', label: loc('Book', 'किताब') },
  { emoji: '🪔', label: loc('Lamp', 'दीया') },
];

/** Build a find-the-picture round. The rule gets more selective as the level rises. */
export function buildFindRound(level: number, rng: { pick<T>(items: readonly T[]): T; sample<T>(items: readonly T[], n: number): T[]; shuffle<T>(items: readonly T[]): T[]; int(a: number, b: number): number; chance(p: number): boolean }): FindRound {
  let rule: FindRound['rule'];
  if (level <= 4) rule = 'mango';
  else if (level <= 8) rule = 'not-orange';
  else if (level <= 12) rule = 'red';
  else rule = rng.pick(['mango', 'not-orange', 'red', 'round'] as const);

  const total = Math.min(9, 3 + Math.floor(level / 2) + (rule === 'mango' ? 0 : 1));
  let answer: FindItem;
  let pool: FindItem[];
  let prompt: Localized;
  switch (rule) {
    case 'mango':
      answer = FIND_MANGO;
      pool = FIND_FRUITS.filter((f) => f.emoji !== FIND_MANGO.emoji);
      prompt = loc('Tap the mango.', 'आम दबाइए।');
      break;
    case 'not-orange':
      answer = rng.pick(FIND_FRUITS.filter((f) => f.emoji !== FIND_ORANGE.emoji && f.emoji !== '🍉' && f.emoji !== '🍐'));
      pool = [FIND_ORANGE, ...FIND_OTHER];
      prompt = loc('Tap a fruit, but not an orange.', 'फल दबाइए, पर संतरा नहीं।');
      break;
    case 'red':
      answer = rng.pick([
        { emoji: '🍎', label: loc('Apple', 'सेब') },
        { emoji: '🍓', label: loc('Berry', 'बेरी') },
      ]);
      pool = FIND_FRUITS.filter((f) => f.emoji !== '🍎' && f.emoji !== '🍓');
      prompt = loc('Tap the red fruit.', 'लाल फल दबाइए।');
      break;
    case 'round':
      answer = rng.pick([FIND_ORANGE, { emoji: '🍎', label: loc('Apple', 'सेब') }, { emoji: '🍉', label: loc('Melon', 'तरबूज़') }]);
      pool = [
        { emoji: '🍌', label: loc('Banana', 'केला') },
        { emoji: '🍐', label: loc('Pear', 'नाशपाती') },
        ...FIND_OTHER,
      ];
      prompt = loc('Tap the round fruit.', 'गोल फल दबाइए।');
      break;
  }
  const distractors = rng.sample(
    pool.filter((p) => p.emoji !== answer.emoji),
    Math.max(3, total - 1),
  );
  const items = rng.shuffle([answer, ...distractors]);
  return {
    kind: 'find',
    items,
    correctIndex: items.indexOf(answer),
    answer,
    prompt,
    columns: items.length > 6 ? 3 : 2,
    rule,
  };
}

export const findTheFruit: GameDefinition<FindRound> = {
  id: 'find-the-fruit',
  domain: 'attention',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 10,
  title: loc('Find the Fruit', 'फल खोजिए'),
  instructions: loc(
    'Read or listen to what to find. Then tap the right picture. The rule can change as you go.',
    'पढ़िए या सुनिए कि क्या खोजना है। फिर सही तस्वीर दबाइए। नियम बदल सकता है।',
  ),
  createRound(level, rng) {
    return buildFindRound(level, rng);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export type StroopColour = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

export const STROOP_COLOURS: Record<StroopColour, { hex: string; label: Localized }> = {
  red: { hex: '#B91C1C', label: loc('Red', 'लाल') },
  blue: { hex: '#1D4ED8', label: loc('Blue', 'नीला') },
  green: { hex: '#15803D', label: loc('Green', 'हरा') },
  yellow: { hex: '#A16207', label: loc('Yellow', 'पीला') },
  purple: { hex: '#7E22CE', label: loc('Purple', 'बैंगनी') },
  orange: { hex: '#C2410C', label: loc('Orange', 'नारंगी') },
};

const STROOP_KEYS = Object.keys(STROOP_COLOURS) as StroopColour[];

export interface StroopRound {
  kind: 'stroop';
  word: StroopColour;
  ink: StroopColour;
  ask: 'ink' | 'word';
  prompt: Localized;
  options: Array<{ key: StroopColour; label: Localized }>;
  correctIndex: number;
  incongruent: boolean;
}

export const colourWord: GameDefinition<StroopRound> = {
  id: 'colour-word',
  domain: 'attention',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 10,
  title: loc('Colour Word', 'रंग और शब्द'),
  instructions: loc(
    'A colour word appears in a different ink colour. Answer the question at the top. Sometimes it asks for the ink colour, sometimes for the word itself.',
    'रंग का एक शब्द अलग रंग की स्याही में दिखता है। ऊपर लिखे सवाल का जवाब दीजिए। कभी स्याही का रंग पूछा जाएगा, कभी शब्द।',
  ),
  createRound(level, rng) {
    const word = rng.pick(STROOP_KEYS);
    const mismatchChance = Math.min(0.85, 0.35 + level * 0.03);
    const mismatch = rng.chance(mismatchChance);
    const ink = mismatch ? rng.pick(STROOP_KEYS.filter((k) => k !== word)) : word;
    const ask: 'ink' | 'word' = level <= 4 ? 'ink' : rng.chance(0.65) ? 'ink' : 'word';
    const correct = ask === 'ink' ? ink : word;
    const others = rng.sample(
      STROOP_KEYS.filter((k) => k !== correct),
      3,
    );
    const keys = rng.shuffle([correct, ...others]);
    return {
      kind: 'stroop',
      word,
      ink,
      ask,
      prompt:
        ask === 'ink'
          ? loc('What colour is the ink?', 'स्याही का रंग क्या है?')
          : loc('What does the word say?', 'शब्द क्या कहता है?'),
      options: keys.map((key) => ({ key, label: STROOP_COLOURS[key].label })),
      correctIndex: keys.indexOf(correct),
      incongruent: word !== ink,
    };
  },
  asChoice(round) {
    return {
      kind: 'choice',
      display: STROOP_COLOURS[round.word].label.en.toUpperCase(),
      prompt: round.prompt,
      options: round.options.map((o) => option(o.label)),
      correctIndex: round.correctIndex,
    };
  },
  score(events, meta) {
    const base = scoreTrials(events, meta.level, { preset: presetFor(meta.level) });
    const trials = trialEvents(events);
    const rt = (incongruent: boolean) =>
      trials
        .filter(
          (e) =>
            e.correct === true &&
            typeof e.reactionMs === 'number' &&
            (e.extra?.incongruent === true) === incongruent,
        )
        .map((e) => e.reactionMs as number);
    const inc = rt(true);
    const con = rt(false);
    const interferenceMs = inc.length > 0 && con.length > 0 ? round3(mean(inc) - mean(con)) : 0;
    return { ...base, extra: { ...base.extra, interferenceMs } };
  },
};
