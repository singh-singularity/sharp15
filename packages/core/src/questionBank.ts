import { createRng } from './rng';
import { presetFor, scoreTrials } from './scoring';
import { loc } from './types';
import type { ChoiceRound, Domain, GameDefinition, Localized, Rng } from './types';
import { numericChoice, option } from './games/util';

/**
 * Gerijoy question bank.
 *
 * The bank holds 10 question types × 10 difficulty levels × 1,000 variants =
 * 100,000 questions. Questions are generated from fixed templates with a seed
 * built from the type, level and variant, so the same id always gives the same
 * question and nothing extra needs to ship in the static bundle.
 *
 * Every question is a simple multiple-choice card (ChoiceRound), so one calm
 * renderer shows them all, with read-aloud prompts in English and Hindi.
 */
export type BankTypeId =
  | 'number-recall'
  | 'tile-count'
  | 'quick-maths'
  | 'missing-number'
  | 'number-series'
  | 'symbol-pattern'
  | 'opposites'
  | 'odd-emoji'
  | 'mirror-shape'
  | 'listen-maths';

export interface BankType {
  id: BankTypeId;
  domain: Domain;
  title: Localized;
  /** A correct answer at or below this time counts as quick for the first test. */
  fastMs: number;
}

export const BANK_TYPES: readonly BankType[] = [
  { id: 'number-recall', domain: 'memory', title: loc('Number Recall', 'संख्या याद कीजिए'), fastMs: 5000 },
  { id: 'tile-count', domain: 'speed', title: loc('Quick Count', 'तेज़ गिनती'), fastMs: 4000 },
  { id: 'quick-maths', domain: 'logic', title: loc('Quick Maths', 'तेज़ हिसाब'), fastMs: 5000 },
  { id: 'missing-number', domain: 'logic', title: loc('Missing Number', 'खाली संख्या'), fastMs: 5000 },
  { id: 'number-series', domain: 'pattern', title: loc('Number Series', 'संख्याओं का क्रम'), fastMs: 5000 },
  { id: 'symbol-pattern', domain: 'pattern', title: loc('Picture Pattern', 'तस्वीरों का क्रम'), fastMs: 4000 },
  { id: 'opposites', domain: 'language', title: loc('Opposites', 'उल्टे शब्द'), fastMs: 4000 },
  { id: 'odd-emoji', domain: 'attention', title: loc('Odd One Out', 'अलग वाला'), fastMs: 3000 },
  { id: 'mirror-shape', domain: 'spatial', title: loc('Mirror Shapes', 'दर्पण आकार'), fastMs: 5000 },
  { id: 'listen-maths', domain: 'hearing', title: loc('Listen and Add', 'सुनकर जोड़िए'), fastMs: 5000 },
];

export const BANK_LEVELS = 10;
export const BANK_VARIANTS = 1000;
export const QUESTION_BANK_SIZE = BANK_TYPES.length * BANK_LEVELS * BANK_VARIANTS;

export interface BankQuestion extends ChoiceRound {
  id: string;
  typeId: BankTypeId;
  domain: Domain;
  level: number;
  variant: number;
}

const TYPE_BY_ID: ReadonlyMap<BankTypeId, BankType> = new Map(BANK_TYPES.map((t) => [t.id, t]));

export function bankType(typeId: BankTypeId): BankType {
  return TYPE_BY_ID.get(typeId)!;
}

function clampLevel(level: number): number {
  return Math.min(BANK_LEVELS, Math.max(1, Math.round(level)));
}

function clampVariant(variant: number): number {
  return Math.min(BANK_VARIANTS - 1, Math.max(0, Math.round(variant)));
}

export function bankQuestionId(typeId: BankTypeId, level: number, variant: number): string {
  return `${typeId}-${clampLevel(level)}-${clampVariant(variant)}`;
}

function localizedKey(value: Localized): string {
  return `${value.en}|${value.hi}`;
}

/** Multiple-choice card with one correct label and three different wrong labels. */
function textChoice(prompt: Localized, correct: string, wrongs: readonly string[], rng: Rng): ChoiceRound {
  const uniqueWrongs: string[] = [];
  for (const wrong of wrongs) {
    if (wrong !== correct && !uniqueWrongs.includes(wrong)) uniqueWrongs.push(wrong);
  }
  let guard = 1;
  while (uniqueWrongs.length < 3) {
    const filler = `?${guard}`;
    if (filler !== correct && !uniqueWrongs.includes(filler)) uniqueWrongs.push(filler);
    guard += 1;
  }
  const labels = rng.shuffle([correct, ...uniqueWrongs.slice(0, 3)]);
  return {
    kind: 'choice',
    prompt,
    options: labels.map((label) => option(label)),
    correctIndex: labels.indexOf(correct),
  };
}

function localizedChoice(
  prompt: Localized,
  display: Localized | undefined,
  correct: Localized,
  wrongs: readonly Localized[],
  rng: Rng,
): ChoiceRound {
  const correctKey = localizedKey(correct);
  const pool: Localized[] = [];
  for (const wrong of wrongs) {
    const key = localizedKey(wrong);
    if (key === correctKey || key === (display ? localizedKey(display) : '')) continue;
    if (!pool.some((p) => localizedKey(p) === key)) pool.push(wrong);
  }
  const picked = pool.slice(0, 3);
  while (picked.length < 3) {
    picked.push(loc('—', '—'));
  }
  const labels = rng.shuffle([correct, ...picked]);
  return {
    kind: 'choice',
    prompt,
    ...(display ? { display: display.en, displayLocalized: display } : {}),
    options: labels.map((label) => option(label)),
    correctIndex: labels.findIndex((label) => localizedKey(label) === correctKey),
  };
}

function numberChoices(prompt: Localized, answer: number, rng: Rng, spread: number, min = 0): ChoiceRound {
  return numericChoice(prompt, answer, rng, spread, min);
}

/* ------------------------------ 1. number recall ---------------------------- */

function numberRecall(level: number, rng: Rng): ChoiceRound {
  const length = 3 + Math.floor(level / 2); // 3 digits at level 1 → 8 at level 10
  const digits: number[] = [];
  digits.push(rng.int(1, 9));
  for (let i = 1; i < length; i++) digits.push(rng.int(0, 9));
  const correct = digits.join('');
  const wrongs: string[] = [];
  const add = (value: string) => {
    if (value !== correct && !wrongs.includes(value) && value.length === length) wrongs.push(value);
  };
  add(digits.slice().reverse().join(''));
  const swapped = digits.slice();
  const at = rng.int(0, length - 2);
  [swapped[at], swapped[at + 1]] = [swapped[at + 1] as number, swapped[at] as number];
  add(swapped.join(''));
  const changed = digits.slice();
  const idx = rng.int(1, length - 1);
  changed[idx] = (changed[idx]! + rng.int(1, 8)) % 10;
  add(changed.join(''));
  let guard = 0;
  while (wrongs.length < 3 && guard < 30) {
    guard += 1;
    add(digits.map((d, i) => (i === 0 ? rng.int(1, 9) : (d + rng.int(1, 9)) % 10)).join(''));
  }
  const base = textChoice(loc('Which number did you see?', 'आपने कौन-सी संख्या देखी थी?'), correct, wrongs, rng);
  return { ...base, display: digits.join(' '), revealMs: Math.max(1400, 4200 - (level - 1) * 260) };
}

/* -------------------------------- 2. tile count ----------------------------- */

const COUNT_EMOJI = ['⭐', '🪔', '🌼', '🐟', '🍎', '🥭', '🦋', '🌙', '🔔', '🌸'] as const;

function tileCount(level: number, rng: Rng): ChoiceRound {
  const emoji = rng.pick(COUNT_EMOJI);
  // Count changes from question to question, and grows with the level:
  // level 1 gives 3–5, level 5 gives 7–10, level 10 gives 11–15.
  const minCount = Math.min(11, 2 + level);
  const maxCount = Math.max(minCount, Math.min(15, 4 + level + Math.floor(level / 2)));
  const count = rng.int(minCount, maxCount);
  const base = numberChoices(
    loc('How many did you see?', 'आपने कितने देखे?'),
    count,
    rng,
    Math.max(2, Math.round(count * 0.3)),
    1,
  );
  return {
    ...base,
    display: Array.from({ length: count }, () => emoji).join(' '),
    revealMs: Math.max(1600, 1800 + count * 120),
  };
}

/* --------------------------------- 3. quick maths --------------------------- */

function mathsQuestion(level: number, rng: Rng): { prompt: Localized; answer: number } {
  const plus = (a: number, b: number) => ({
    prompt: loc(`What is ${a} + ${b}?`, `${a} + ${b} कितना है?`),
    answer: a + b,
  });
  const minus = (a: number, b: number) => ({
    prompt: loc(`What is ${a} − ${b}?`, `${a} − ${b} कितना है?`),
    answer: a - b,
  });
  const times = (a: number, b: number) => ({
    prompt: loc(`What is ${a} × ${b}?`, `${a} × ${b} कितना है?`),
    answer: a * b,
  });
  const divide = (a: number, b: number) => ({
    prompt: loc(`What is ${a} ÷ ${b}?`, `${a} ÷ ${b} कितना है?`),
    answer: a / b,
  });
  if (level <= 2) {
    return rng.chance(0.6) ? plus(rng.int(2, 9), rng.int(2, 9)) : minus(rng.int(5, 15), rng.int(1, 5));
  }
  if (level <= 4) {
    const pick = rng.int(0, 2);
    if (pick === 0) return plus(rng.int(11, 35), rng.int(5, 24));
    if (pick === 1) return minus(rng.int(20, 55), rng.int(4, 19));
    return times(rng.int(2, 5), rng.int(2, 6));
  }
  if (level <= 6) {
    const pick = rng.int(0, 2);
    if (pick === 0) return plus(rng.int(21, 69), rng.int(11, 39));
    if (pick === 1) return minus(rng.int(45, 99), rng.int(11, 39));
    return times(rng.int(3, 7), rng.int(3, 8));
  }
  if (level <= 8) {
    const pick = rng.int(0, 3);
    if (pick === 0) return plus(rng.int(48, 129), rng.int(23, 79));
    if (pick === 1) return minus(rng.int(90, 180), rng.int(21, 79));
    if (pick === 2) return times(rng.int(6, 9), rng.int(6, 9));
    return divide(rng.int(2, 6) * rng.int(3, 9), rng.int(2, 6));
  }
  const pick = rng.int(0, 4);
  if (pick === 0) return times(rng.int(12, 29), rng.int(4, 9));
  if (pick === 1) return plus(rng.int(240, 680), rng.int(130, 490));
  if (pick === 2) return minus(rng.int(320, 900), rng.int(90, 280));
  if (pick === 3) {
    const divisor = rng.int(6, 12);
    return divide(divisor * rng.int(5, 14), divisor);
  }
  // Two steps in one: multiply, then add.
  const a = rng.int(6, 14);
  const b = rng.int(5, 9);
  const c = rng.int(12, 60);
  return {
    prompt: loc(`What is ${a} × ${b} + ${c}?`, `${a} × ${b} + ${c} कितना है?`),
    answer: a * b + c,
  };
}

function quickMaths(level: number, rng: Rng): ChoiceRound {
  const { prompt, answer } = mathsQuestion(level, rng);
  return numberChoices(prompt, answer, rng, Math.max(2, Math.round(Math.abs(answer) * 0.25)), 0);
}

/* ------------------------------- 4. missing number -------------------------- */

function missingNumber(level: number, rng: Rng): ChoiceRound {
  let prompt: Localized;
  let answer: number;
  if (level <= 3) {
    const total = rng.int(8, 16);
    const shown = rng.int(2, total - 2);
    answer = total - shown;
    prompt = loc(`${shown} + ? = ${total}. What is the missing number?`, `${shown} + ? = ${total}। खाली जगह में कौन-सी संख्या आएगी?`);
  } else if (level <= 6) {
    if (rng.chance(0.5)) {
      const total = rng.int(25, 90);
      const shown = rng.int(7, total - 5);
      answer = total - shown;
      prompt = loc(`${shown} + ? = ${total}. What is the missing number?`, `${shown} + ? = ${total}। खाली जगह में कौन-सी संख्या आएगी?`);
    } else {
      const total = rng.int(60, 150);
      const part = rng.int(18, total - 10);
      answer = total - part;
      prompt = loc(`${total} − ? = ${part}. What is the missing number?`, `${total} − ? = ${part}। खाली जगह में कौन-सी संख्या आएगी?`);
    }
  } else if (level <= 8) {
    const factor = rng.int(2, 7);
    answer = rng.int(2, 9);
    prompt = loc(`${factor} × ? = ${factor * answer}. What is the missing number?`, `${factor} × ? = ${factor * answer}। खाली जगह में कौन-सी संख्या आएगी?`);
  } else {
    const kind = rng.int(0, 2);
    if (kind === 0) {
      const factor = rng.int(4, 9);
      answer = rng.int(5, 15);
      prompt = loc(`${factor} × ? = ${factor * answer}. What is the missing number?`, `${factor} × ? = ${factor * answer}। खाली जगह में कौन-सी संख्या आएगी?`);
    } else if (kind === 1) {
      const a = rng.int(35, 90);
      const b = rng.int(20, 70);
      answer = rng.int(18, 85);
      prompt = loc(`(${a} + ${b}) + ? = ${a + b + answer}. What is the missing number?`, `(${a} + ${b}) + ? = ${a + b + answer}। खाली जगह में कौन-सी संख्या आएगी?`);
    } else {
      const total = rng.int(160, 420);
      const part = rng.int(45, total - 40);
      answer = total - part;
      prompt = loc(`${total} − ? = ${part}. What is the missing number?`, `${total} − ? = ${part}। खाली जगह में कौन-सी संख्या आएगी?`);
    }
  }
  return numberChoices(prompt, answer, rng, Math.max(2, Math.round(answer * 0.3)), 0);
}

/* -------------------------------- 5. number series -------------------------- */

function numberSeries(level: number, rng: Rng): ChoiceRound {
  let shown: number[];
  let answer: number;
  const mode =
    level <= 2
      ? 'add'
      : level <= 4
        ? rng.pick(['add', 'sub'] as const)
        : level <= 6
          ? rng.pick(['add', 'sub', 'mult'] as const)
          : level <= 8
            ? rng.pick(['altAdd', 'square', 'mult'] as const)
            : rng.pick(['fib', 'twoStep', 'square', 'altAdd'] as const);
  if (mode === 'add') {
    const step = rng.int(2, level <= 2 ? 5 : 9);
    const start = rng.int(1, 12);
    shown = [0, 1, 2, 3].map((i) => start + i * step);
    answer = start + 4 * step;
  } else if (mode === 'sub') {
    const step = rng.int(2, 7);
    const start = 30 + rng.int(0, 60);
    shown = [0, 1, 2, 3].map((i) => start - i * step);
    answer = start - 4 * step;
  } else if (mode === 'mult') {
    const factor = level <= 6 ? 2 : rng.pick([2, 3] as const);
    const base = rng.int(1, factor === 3 ? 4 : 6);
    shown = [0, 1, 2, 3].map((i) => base * Math.pow(factor, i));
    answer = base * Math.pow(factor, 4);
  } else if (mode === 'altAdd') {
    const first = rng.int(2, 9);
    const second = rng.int(2, 9);
    const seq = [rng.int(1, 9)];
    for (let i = 1; i < 5; i++) seq.push((seq[i - 1] as number) + (i % 2 === 1 ? first : second));
    shown = seq.slice(0, 4);
    answer = seq[4] as number;
  } else if (mode === 'square') {
    const start = rng.int(1, level >= 9 ? 7 : 5);
    shown = [0, 1, 2, 3].map((i) => (start + i) * (start + i));
    answer = (start + 4) * (start + 4);
  } else if (mode === 'fib') {
    const a = rng.int(1, 5);
    const b = rng.int(2, 6);
    shown = [a, b, a + b, a + 2 * b];
    answer = shown[2]! + shown[3]!;
  } else {
    const start = rng.int(2, 6);
    const seq = [start];
    for (let i = 1; i < 5; i++) seq.push(seq[i - 1]! * 2 + 1);
    shown = seq.slice(0, 4);
    answer = seq[4] as number;
  }
  const base = numberChoices(
    loc('What number comes next?', 'अगली संख्या कौन-सी है?'),
    answer,
    rng,
    Math.max(2, Math.round(Math.abs(answer) * 0.25)),
    0,
  );
  return { ...base, display: `${shown.join('   ')}   ?` };
}

/* -------------------------------- 6. symbol pattern ------------------------- */

const PATTERN_SYMBOLS = ['🍎', '🌼', '🪔', '⭐', '🌙', '🐟', '🥭', '🦋', '🔔'] as const;

function symbolPattern(level: number, rng: Rng): ChoiceRound {
  const picks = rng.sample(PATTERN_SYMBOLS, 3);
  const [a, b, c] = picks as [string, string, string];
  const family =
    level <= 2
      ? 'ab'
      : level <= 4
        ? rng.pick(['abb', 'aab'] as const)
        : level <= 6
          ? rng.pick(['abc', 'aabb'] as const)
          : level <= 8
            ? rng.pick(['grow', 'abc', 'abb'] as const)
            : rng.pick(['grow', 'abc', 'aab'] as const);
  let seq: string[];
  if (family === 'ab') seq = [a, b, a, b, a];
  else if (family === 'abb') seq = [a, b, b, a, b, b];
  else if (family === 'aab') seq = [a, a, b, a, a, b];
  else if (family === 'aabb') seq = [a, a, b, b, a, a, b, b];
  else if (family === 'abc') seq = [a, b, c, a, b, c];
  else seq = [a, b, b, a, b, b, b];
  const shown = seq.slice(0, 4);
  const answer = seq[4] as string;
  const wrongs = PATTERN_SYMBOLS.filter((s) => s !== answer);
  return {
    ...textChoice(loc('What comes next?', 'अगला क्या आएगा?'), answer, wrongs, rng),
    display: `${shown.join('  ')}  ?`,
  };
}

/* --------------------------------- 7. opposites ----------------------------- */

interface WordPair {
  a: Localized;
  b: Localized;
}

const OPPOSITE_PAIRS: readonly WordPair[] = [
  { a: loc('big', 'बड़ा'), b: loc('small', 'छोटा') },
  { a: loc('hot', 'गरम'), b: loc('cold', 'ठंडा') },
  { a: loc('day', 'दिन'), b: loc('night', 'रात') },
  { a: loc('up', 'ऊपर'), b: loc('down', 'नीचे') },
  { a: loc('old', 'पुराना'), b: loc('new', 'नया') },
  { a: loc('open', 'खुला'), b: loc('closed', 'बंद') },
  { a: loc('fast', 'तेज़'), b: loc('slow', 'धीमा') },
  { a: loc('wet', 'गीला'), b: loc('dry', 'सूखा') },
  { a: loc('full', 'भरा'), b: loc('empty', 'खाली') },
  { a: loc('near', 'पास'), b: loc('far', 'दूर') },
  { a: loc('rich', 'अमीर'), b: loc('poor', 'गरीब') },
  { a: loc('start', 'शुरू'), b: loc('end', 'अंत') },
  { a: loc('true', 'सच'), b: loc('false', 'झूठ') },
  { a: loc('tall', 'लंबा'), b: loc('short', 'छोटा') },
  { a: loc('heavy', 'भारी'), b: loc('light', 'हल्का') },
  { a: loc('sweet', 'मीठा'), b: loc('bitter', 'कड़वा') },
  { a: loc('clean', 'साफ़'), b: loc('dirty', 'गंदा') },
  { a: loc('inside', 'अंदर'), b: loc('outside', 'बाहर') },
  { a: loc('buy', 'खरीदना'), b: loc('sell', 'बेचना') },
  { a: loc('laugh', 'हँसना'), b: loc('cry', 'रोना') },
  { a: loc('friend', 'मित्र'), b: loc('enemy', 'शत्रु') },
  { a: loc('high', 'ऊँचा'), b: loc('low', 'नीचा') },
  { a: loc('hard', 'कठोर'), b: loc('soft', 'नरम') },
  { a: loc('first', 'पहला'), b: loc('last', 'आख़िरी') },
  { a: loc('more', 'ज़्यादा'), b: loc('less', 'कम') },
  { a: loc('win', 'जीत'), b: loc('lose', 'हार') },
  { a: loc('morning', 'सुबह'), b: loc('evening', 'शाम') },
  { a: loc('question', 'सवाल'), b: loc('answer', 'जवाब') },
  { a: loc('give', 'देना'), b: loc('take', 'लेना') },
  { a: loc('come', 'आना'), b: loc('go', 'जाना') },
  { a: loc('talk', 'बोलना'), b: loc('listen', 'सुनना') },
  { a: loc('remember', 'याद रखना'), b: loc('forget', 'भूलना') },
  { a: loc('early', 'जल्दी'), b: loc('late', 'देर') },
  { a: loc('easy', 'आसान'), b: loc('difficult', 'कठिन') },
  { a: loc('same', 'एक जैसा'), b: loc('different', 'अलग') },
  { a: loc('begin', 'शुरू करना'), b: loc('finish', 'पूरा करना') },
  { a: loc('sweet', 'मीठा'), b: loc('sour', 'खट्टा') },
  { a: loc('summer', 'गर्मी'), b: loc('winter', 'सर्दी') },
  { a: loc('save', 'बचाना'), b: loc('spend', 'खर्च करना') },
  { a: loc('love', 'प्यार'), b: loc('hate', 'नफ़रत') },
  { a: loc('often', 'अक्सर'), b: loc('rarely', 'कभी-कभार') },
  { a: loc('always', 'हमेशा'), b: loc('never', 'कभी नहीं') },
  { a: loc('wide', 'चौड़ा'), b: loc('narrow', 'पतला') },
  { a: loc('rough', 'खुरदुरा'), b: loc('smooth', 'चिकना') },
  { a: loc('brave', 'बहादुर'), b: loc('afraid', 'डरपोक') },
];

function opposites(level: number, rng: Rng): ChoiceRound {
  const pool = level <= 4 ? OPPOSITE_PAIRS.slice(0, 14) : OPPOSITE_PAIRS;
  const pair = rng.pick(pool);
  const flip = rng.chance(0.5);
  const word = flip ? pair.b : pair.a;
  const correct = flip ? pair.a : pair.b;
  const wrongs: Localized[] = [];
  const others = rng.shuffle(pool.filter((p) => p !== pair));
  for (const other of others) {
    for (const candidate of [other.a, other.b]) {
      if (localizedKey(candidate) !== localizedKey(correct) && localizedKey(candidate) !== localizedKey(word)) {
        wrongs.push(candidate);
      }
      if (wrongs.length >= 3) break;
    }
    if (wrongs.length >= 3) break;
  }
  return localizedChoice(
    loc(`Which word is the opposite of “${word.en}”?`, `“${word.hi}” का उल्टा शब्द कौन-सा है?`),
    word,
    correct,
    wrongs,
    rng,
  );
}

/* --------------------------------- 8. odd emoji ----------------------------- */

const ODD_POSITIONS: readonly Localized[] = [
  loc('First', 'पहला'),
  loc('Second', 'दूसरा'),
  loc('Third', 'तीसरा'),
  loc('Fourth', 'चौथा'),
];

const SIMILAR_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['🍎', '🍓'],
  ['🌼', '🌻'],
  ['🐕', '🐈'],
  ['🚲', '🛺'],
  ['🥛', '🍵'],
  ['🍌', '🥭'],
  ['🌙', '☀️'],
  ['🐟', '🐠'],
  ['🪔', '🕯️'],
  ['⭐', '✨'],
  ['🍅', '🔴'],
  ['🌳', '🌲'],
  ['🥭', '🍋'],
  ['🦋', '🐝'],
  ['🔔', '🥁'],
  ['🐐', '🐑'],
  ['🪑', '🛋️'],
  ['🍋', '🍈'],
];

const DIFFERENT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['🍎', '🐘'],
  ['🪁', '🚌'],
  ['🌼', '🐟'],
  ['🪔', '⭐'],
  ['🚲', '🥛'],
  ['🐈', '🌙'],
  ['🛺', '🍌'],
  ['🌻', '🔴'],
  ['🐐', '🚲'],
  ['🔔', '🥭'],
  ['🦋', '🪁'],
  ['🥁', '🍅'],
];

function oddEmoji(level: number, rng: Rng): ChoiceRound {
  const [main, odd] = level <= 3 ? rng.pick(DIFFERENT_PAIRS) : rng.pick(SIMILAR_PAIRS);
  const oddAt = rng.int(0, 3);
  const row = Array.from({ length: 4 }, (_, i) => (i === oddAt ? odd : main));
  const options = ODD_POSITIONS.map((p) => option(p));
  return {
    kind: 'choice',
    prompt: loc('Which one is different?', 'इनमें से अलग कौन-सा है?'),
    display: row.join('   '),
    options,
    correctIndex: oddAt,
  };
}

/* -------------------------------- 9. mirror shape --------------------------- */

const ARROWS = ['◀', '▶', '▲', '▼'] as const;
const MIRROR_H: Record<string, string> = { '◀': '▶', '▶': '◀', '▲': '▲', '▼': '▼' };
const FLIP_V: Record<string, string> = { '◀': '◀', '▶': '▶', '▲': '▼', '▼': '▲' };

function mirrorShape(level: number, rng: Rng): ChoiceRound {
  const length = 3 + Math.floor((level - 1) / 3); // 3 → 6 arrows
  for (let attempt = 0; attempt < 60; attempt++) {
    const source = Array.from({ length }, () => rng.pick(ARROWS));
    const text = source.join(' ');
    const mirrored = source.map((a) => MIRROR_H[a]!).join(' ');
    if (mirrored === text) continue;
    const candidates = [
      mirrored,
      text,
      source.slice().reverse().join(' '),
      source.map((a) => FLIP_V[a]!).join(' '),
      source.map((a) => FLIP_V[a]!).reverse().join(' '),
    ];
    const unique: string[] = [];
    for (const c of candidates) if (!unique.includes(c)) unique.push(c);
    if (unique.length < 4) continue;
    const picked = unique.slice(0, 4);
    const base = textChoice(
      loc('Which row is the left-right mirror of this one?', 'इस पंक्ति का बाएँ-दाएँ पलटा कौन-सी पंक्ति है?'),
      mirrored,
      picked.filter((p) => p !== mirrored),
      rng,
    );
    return { ...base, display: text };
  }
  // Never reached in practice; a fixed, valid fallback keeps the type total.
  const source = '◀ ▶ ▲ ◀';
  const mirrored = '▶ ◀ ▲ ▶';
  const base = textChoice(
    loc('Which row is the left-right mirror of this one?', 'इस पंक्ति का बाएँ-दाएँ पलटा कौन-सी पंक्ति है?'),
    mirrored,
    ['◀ ▶ ▲ ◀', '◀ ▲ ▶ ◀', '▶ ◀ ▼ ▶'],
    rng,
  );
  return { ...base, display: source };
}

/* -------------------------------- 10. listen maths -------------------------- */

function listenMaths(level: number, rng: Rng): ChoiceRound {
  let prompt: Localized;
  let answer: number;
  if (level <= 2) {
    const a = rng.int(2, 9);
    const b = rng.int(2, 9);
    answer = a + b;
    prompt = loc(`What is ${a} plus ${b}?`, `${a} और ${b} का जोड़ कितना है?`);
  } else if (level <= 4) {
    if (rng.chance(0.6)) {
      const a = rng.int(8, 18);
      const b = rng.int(2, 9);
      answer = a + b;
      prompt = loc(`What is ${a} plus ${b}?`, `${a} और ${b} का जोड़ कितना है?`);
    } else {
      const a = rng.int(10, 20);
      const b = rng.int(2, 8);
      answer = a - b;
      prompt = loc(`What is ${a} minus ${b}?`, `${a} में से ${b} घटाइए, कितना बचेगा?`);
    }
  } else if (level <= 6) {
    const a = rng.int(15, 60);
    const b = rng.int(10, 39);
    answer = a + b;
    prompt = loc(`What is ${a} plus ${b}?`, `${a} और ${b} का जोड़ कितना है?`);
  } else if (level <= 8) {
    const a = rng.int(40, 95);
    const b = rng.int(11, 39);
    answer = a - b;
    prompt = loc(`What is ${a} minus ${b}?`, `${a} में से ${b} घटाइए, कितना बचेगा?`);
  } else {
    const a = rng.int(12, 48);
    const b = rng.int(11, 39);
    const c = rng.int(8, 29);
    answer = a + b + c;
    prompt = loc(`What is ${a} plus ${b} plus ${c}?`, `${a} और ${b} और ${c} का जोड़ कितना है?`);
  }
  return numberChoices(prompt, answer, rng, Math.max(2, Math.round(answer * 0.25)), 0);
}

function build(typeId: BankTypeId, level: number, rng: Rng): ChoiceRound {
  switch (typeId) {
    case 'number-recall':
      return numberRecall(level, rng);
    case 'tile-count':
      return tileCount(level, rng);
    case 'quick-maths':
      return quickMaths(level, rng);
    case 'missing-number':
      return missingNumber(level, rng);
    case 'number-series':
      return numberSeries(level, rng);
    case 'symbol-pattern':
      return symbolPattern(level, rng);
    case 'opposites':
      return opposites(level, rng);
    case 'odd-emoji':
      return oddEmoji(level, rng);
    case 'mirror-shape':
      return mirrorShape(level, rng);
    case 'listen-maths':
      return listenMaths(level, rng);
  }
}

/** One question from the 100,000-question bank. Same id always gives the same card. */
export function bankQuestion(typeId: BankTypeId, level: number, variant: number): BankQuestion {
  const lvl = clampLevel(level);
  const v = clampVariant(variant);
  const rng = createRng(`gerijoy-bank-${typeId}-${lvl}-${v}`);
  const meta = bankType(typeId);
  const round = build(typeId, lvl, rng);
  return {
    ...round,
    id: bankQuestionId(typeId, lvl, v),
    typeId,
    domain: meta.domain,
    level: lvl,
    variant: v,
  };
}

/**
 * A small daily game built from one question type in the bank. Its round
 * level (1–20) maps to the bank's 1–10 levels, so the Daily Mix ladder and
 * History levels work with it unchanged.
 *
 * One fast correct answer (within the type's few-second limit) jumps four
 * ladder levels, which is two bank levels at once. Two slower right answers
 * move up one bank level, and one miss moves down one.
 */
export function bankGame(typeId: BankTypeId, rounds = 3): GameDefinition<BankQuestion> {
  const meta = bankType(typeId);
  return {
    id: `bank-${typeId}`,
    domain: meta.domain,
    inputs: ['touch'],
    levels: [1, 20],
    rounds,
    title: meta.title,
    instructions: loc(
      'Answer the questions. A quick right answer brings a harder question. A miss brings an easier one.',
      'सवालों के जवाब दीजिए। जल्दी सही जवाब देने पर अगला सवाल कठिन आएगा। गलत जवाब पर आसान आएगा।',
    ),
    fastMs: meta.fastMs,
    ladder: {
      upStreak: 2,
      downStreak: 1,
      fastBonus: 1,
      upStep: 2,
      downStep: 2,
      fastStep: 4,
      min: 1,
      max: 20,
    },
    createRound(level, rng, trial) {
      const bankLevel = Math.min(BANK_LEVELS, Math.max(1, Math.ceil(level / 2)));
      const variant = (rng.int(0, BANK_VARIANTS - 1) + trial * 137) % BANK_VARIANTS;
      return bankQuestion(typeId, bankLevel, variant);
    },
    asChoice: (round) => round,
    score: (events, scoreMeta) =>
      scoreTrials(events, scoreMeta.level, { preset: presetFor(scoreMeta.level) }),
  };
}

/** One daily game for each of the ten bank question types. */
export const BANK_GAMES: readonly GameDefinition<BankQuestion>[] = BANK_TYPES.map((type) =>
  bankGame(type.id),
);

export const BANK_GAME_BY_ID: ReadonlyMap<string, GameDefinition<BankQuestion>> = new Map(
  BANK_GAMES.map((game) => [game.id, game]),
);

let cachedBank: BankQuestion[] | null = null;

/** The full list of 100,000 questions, built once and kept in memory. */
export function buildQuestionBank(): BankQuestion[] {
  if (cachedBank) return cachedBank;
  const out: BankQuestion[] = [];
  for (const type of BANK_TYPES) {
    for (let level = 1; level <= BANK_LEVELS; level++) {
      for (let variant = 0; variant < BANK_VARIANTS; variant++) {
        out.push(bankQuestion(type.id, level, variant));
      }
    }
  }
  cachedBank = out;
  return out;
}

