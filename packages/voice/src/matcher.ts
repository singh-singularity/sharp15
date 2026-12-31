import { levenshtein, normalizeText, similarity, toDigits, transliterate } from './normalize';

export interface MatchResult {
  matched: boolean;
  /** 0..1, higher is better. */
  score: number;
  /** The accepted answer that came closest. */
  best: string;
  /** Normalised spoken text (lowercase, digits). */
  normalized: string;
}

function prepare(text: string): string {
  return normalizeText(toDigits(normalizeText(text)));
}

function allowedEdits(length: number): number {
  if (length <= 3) return 0;
  if (length <= 7) return 1;
  return 2;
}

function compare(spoken: string, accepted: string): { ok: boolean; score: number } {
  const direct = compareNormalized(spoken, accepted);
  if (direct.ok) return direct;
  // Try both answers in Latin letters: "chabi" ↔ "चाबी", "hathi" ↔ "हाथी".
  const spokenLatin = normalizeText(transliterate(spoken));
  const acceptedLatin = normalizeText(transliterate(accepted));
  if (spokenLatin !== spoken || acceptedLatin !== accepted) {
    const indirect = compareNormalized(spokenLatin, acceptedLatin);
    if (indirect.ok) return indirect;
  }
  return direct;
}

function compareNormalized(spoken: string, accepted: string): { ok: boolean; score: number } {
  if (!spoken || !accepted) return { ok: false, score: 0 };
  if (spoken === accepted) return { ok: true, score: 1 };

  const spokenTokens = spoken.split(' ');
  const acceptedTokens = accepted.split(' ');

  // The accepted phrase appears inside what was said ("it is seven" contains "seven").
  if (acceptedTokens.length >= 1 && spokenTokens.length > acceptedTokens.length) {
    for (let i = 0; i + acceptedTokens.length <= spokenTokens.length; i++) {
      const slice = spokenTokens.slice(i, i + acceptedTokens.length).join(' ');
      if (slice === accepted) return { ok: true, score: 0.92 };
    }
  }

  // Numbers written as digits compare exactly; otherwise allow small typing errors.
  if (/^\d+$/.test(spoken) || /^\d+$/.test(accepted)) {
    return { ok: spoken === accepted, score: spoken === accepted ? 1 : 0 };
  }
  const distance = levenshtein(spoken, accepted);
  const limit = allowedEdits(Math.min(spoken.length, accepted.length));
  return { ok: distance <= limit, score: similarity(spoken, accepted) };
}

/**
 * Forgiving answer matcher for spoken words: synonyms (the accepted list),
 * Hindi/English, edit distance and number words or digits ("seven" = "7" = "सात").
 */
export function matchAnswer(spoken: string, accepted: readonly string[]): MatchResult {
  const normalized = prepare(spoken);
  let best: { ok: boolean; score: number; answer: string } = { ok: false, score: 0, answer: '' };
  for (const answer of accepted) {
    const candidate = prepare(answer);
    const result = compare(normalized, candidate);
    if (result.ok && !best.ok) {
      best = { ...result, answer };
    } else if (result.ok === best.ok && result.score > best.score) {
      best = { ...result, answer };
    }
  }
  return { matched: best.ok, score: Math.round(best.score * 1000) / 1000, best: best.answer, normalized };
}

/** Count distinct real words in a fluency transcript ("dog, cat, dog" → 2). */
const FILLER = new Set(['um', 'uh', 'hmm', 'matlab', 'मतलब', 'अं', 'ए', 'और', 'and', 'the', 'a', 'an']);

export function uniqueWords(transcripts: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const transcript of transcripts) {
    for (const token of normalizeText(toDigits(transcript)).split(' ')) {
      if (token.length < 2) continue;
      if (FILLER.has(token)) continue;
      seen.add(token);
    }
  }
  return [...seen];
}
