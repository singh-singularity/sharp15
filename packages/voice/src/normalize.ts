const PUNCTUATION = /[.,!?;:'"“”‘’()\-_/\\|।॥]+/g;

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const EN_NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
};

const HI_NUMBER_WORDS: Record<string, string> = {
  शून्य: '0',
  एक: '1',
  दो: '2',
  तीन: '3',
  चार: '4',
  पाँच: '5',
  पांच: '5',
  छह: '6',
  छः: '6',
  सात: '7',
  आठ: '8',
  नौ: '9',
  दस: '10',
  ग्यारह: '11',
  बारह: '12',
  तेरह: '13',
  चौदह: '14',
  पंद्रह: '15',
  सोलह: '16',
  सत्रह: '17',
  अठारह: '18',
  उन्नीस: '19',
  बीस: '20',
};

/** Lowercase, strip punctuation, collapse spaces. Keeps Devanagari as is. */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(PUNCTUATION, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Replace Devanagari digits and English/Hindi number words with digits. */
export function toDigits(input: string): string {
  const converted = input.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  return converted
    .split(/(\s+)/)
    .map((token) => {
      const clean = token.replace(PUNCTUATION, '').trim();
      if (!clean) return token;
      return EN_NUMBER_WORDS[clean] ?? HI_NUMBER_WORDS[clean] ?? token;
    })
    .join('');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (previous[j] as number) + 1,
        (current[j - 1] as number) + 1,
        (previous[j - 1] as number) + cost,
      );
    }
    previous = current;
  }
  return previous[b.length] as number;
}

export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
}

const DEV_CONS_VOWEL: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h',
};
const DEV_INDEPENDENT: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
};

/**
 * Rough Devanagari → Latin transliteration so that an English spelling of a
 * Hindi word ("chabi") can match the Devanagari answer ("चाबी").
 */
const DEV_LATIN_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
};

export function transliterate(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    const latin = DEV_LATIN_CONSONANTS[ch];
    if (latin !== undefined) {
      out += latin;
      const next = text[i + 1];
      if (next === '्') {
        i += 1;
      } else if (next && next in DEV_CONS_VOWEL) {
        out += DEV_CONS_VOWEL[next];
        i += 1;
      } else if (next === '़' || next === 'ॉ' || next === 'ॅ') {
        out += 'a';
      } else {
        out += 'a';
      }
      continue;
    }
    if (ch in DEV_INDEPENDENT) {
      out += DEV_INDEPENDENT[ch];
    } else if (ch in DEV_CONS_VOWEL) {
      out += DEV_CONS_VOWEL[ch];
    } else if (ch === '़' || ch === '्') {
      // ignore nukta and virama
    } else {
      out += ch;
    }
  }
  return out;
}

/** Devanagari first letters mapped to Latin, for "starts with letter" checks. */
const DEVANAGARI_INITIALS: Record<string, string> = {
  अ: 'A', आ: 'A', इ: 'I', ई: 'I', उ: 'U', ऊ: 'U', ऋ: 'R', ए: 'E', ऐ: 'A', ओ: 'O', औ: 'A',
  क: 'K', ख: 'K', ग: 'G', घ: 'G', ङ: 'N',
  च: 'C', छ: 'C', ज: 'J', झ: 'J', ञ: 'N',
  ट: 'T', ठ: 'T', ड: 'D', ढ: 'D', ण: 'N',
  त: 'T', थ: 'T', द: 'D', ध: 'D', न: 'N',
  प: 'P', फ: 'F', ब: 'B', भ: 'B', म: 'M',
  य: 'Y', र: 'R', ल: 'L', व: 'V',
  श: 'S', ष: 'S', स: 'S', ह: 'H',
};

/** First Latin letter of a word, also for Devanagari words (हाथी → H). */
export function initialLetter(word: string): string {
  const clean = normalizeText(word);
  if (!clean) return '';
  const first = clean[0] as string;
  const mapped = DEVANAGARI_INITIALS[first];
  if (mapped) return mapped;
  return first.toUpperCase();
}

export function startsWithLetter(word: string, letter: string): boolean {
  return initialLetter(word) === letter.trim().toUpperCase();
}
