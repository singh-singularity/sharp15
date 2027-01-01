import type { Localized, Rng } from '../types';

/** A short spoken question and the number the player types. */
export interface ListenQuestion {
  /** Spoken sentence with number words, one per language. */
  spoken: Localized;
  /** The number the player types. */
  answer: number;
}

const NUMBERS_EN = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

const NUMBERS_HI = [
  'शून्य',
  'एक',
  'दो',
  'तीन',
  'चार',
  'पाँच',
  'छह',
  'सात',
  'आठ',
  'नौ',
  'दस',
  'ग्यारह',
  'बारह',
  'तेरह',
  'चौदह',
  'पंद्रह',
  'सोलह',
  'सत्रह',
  'अठारह',
  'उन्नीस',
  'बीस',
];

/** English number word for 0–20, so the spoken voice reads a word, not a symbol. */
export function numberWordEn(n: number): string {
  return NUMBERS_EN[n] ?? String(n);
}

/** Hindi number word for 0–20, so the spoken voice reads a word, not a symbol. */
export function numberWordHi(n: number): string {
  return NUMBERS_HI[n] ?? String(n);
}

/**
 * A short spoken arithmetic question with number words, used by the
 * “Listen and Answer” game and the monthly hearing check. Answers stay
 * between 0 and 20 so the keypad is simple.
 *
 * - Level 1–7: easy sums with small numbers ("five and three").
 * - Level 8–14: take away within 20.
 * - Level 15–20: sums up to 20.
 */
export function generateListenQuestion(rng: Rng, level = 5): ListenQuestion {
  const lvl = Math.min(20, Math.max(1, Math.round(level)));
  let a: number;
  let b: number;
  let op: 'plus' | 'minus';
  if (lvl <= 7) {
    a = rng.int(1, 5);
    b = rng.int(1, 4);
    op = 'plus';
  } else if (lvl <= 14) {
    a = rng.int(6, 20);
    b = rng.int(1, Math.max(1, a - 1));
    op = 'minus';
  } else {
    a = rng.int(8, 15);
    b = rng.int(1, 20 - a);
    op = 'plus';
  }
  const answer = op === 'plus' ? a + b : a - b;
  const enA = numberWordEn(a);
  const enB = numberWordEn(b);
  const hiA = numberWordHi(a);
  const hiB = numberWordHi(b);
  const spoken: Localized =
    op === 'plus'
      ? {
          en: `What is ${enA} plus ${enB}?`,
          hi: `${hiA} और ${hiB} का जोड़ कितना होता है?`,
        }
      : {
          en: `What is ${enA} minus ${enB}?`,
          hi: `${hiA} में से ${hiB} घटाइए, कितना बचेगा?`,
        };
  return { spoken, answer };
}
