import { attemptScore, clamp, round3 } from './scoring';
import { DOMAINS } from './types';
import type { AttemptRecord, Domain } from './types';

/**
 * Four practice vectors (buckets). Every vector holds several tests with
 * different weights, so one weak day in one game does not move the whole
 * vector far.
 */
export type VectorId = 'cognitive' | 'physical' | 'hearing' | 'eyes';

export const VECTOR_IDS: readonly VectorId[] = ['cognitive', 'physical', 'hearing', 'eyes'];

/** The accuracy we aim for: hard enough to feel worth it, easy enough to enjoy. */
export const TARGET_ACCURACY = 0.85;
/** Accuracy at or above this adds one level for the next day. */
export const KEEP_HIGH = 0.9;
/** Accuracy below this takes one level off for the next day. */
export const KEEP_LOW = 0.8;
/** Score half-life in days: an attempt a week old counts half as much. */
export const RECENCY_HALF_LIFE_DAYS = 7;
/** After this many days without a test, the next level eases down one. */
export const RESTART_DAYS = 10;
/** Priority (practice need) for a test that was never played. */
export const UNSEEN_NEED = 0.4;

export interface VectorTestDef {
  /** Game id, or `domain:<name>` for old attempts that only carry a domain. */
  id: string;
  domain: Domain;
  weight: number;
}

export interface VectorDef {
  id: VectorId;
  tests: readonly VectorTestDef[];
}

/**
 * Tests and weights per vector. A test can feed two vectors (for example Spot
 * the Match feeds thinking and eyes), with a different weight in each.
 */
export const VECTOR_TESTS: readonly VectorDef[] = [
  {
    id: 'cognitive',
    tests: [
      { id: 'mental-maths', domain: 'logic', weight: 1.2 },
      { id: 'bazaar-maths', domain: 'logic', weight: 1.0 },
      { id: 'sort-by-the-rule', domain: 'logic', weight: 0.8 },
      { id: 'read-and-recall', domain: 'language', weight: 1.1 },
      { id: 'word-jumble', domain: 'language', weight: 1.0 },
      { id: 'light-the-tiles', domain: 'memory', weight: 1.2 },
      { id: 'shopping-list', domain: 'memory', weight: 1.1 },
      { id: 'card-pairs', domain: 'memory', weight: 0.9 },
      { id: 'what-comes-next', domain: 'pattern', weight: 1.1 },
      { id: 'rangoli-repeat', domain: 'pattern', weight: 0.8 },
      { id: 'spot-the-match', domain: 'speed', weight: 1.0 },
      { id: 'quick-tap', domain: 'speed', weight: 0.8 },
      { id: 'odd-one-out', domain: 'attention', weight: 0.9 },
      { id: 'colour-word', domain: 'attention', weight: 1.0 },
    ],
  },
  {
    id: 'physical',
    tests: [
      { id: 'sit-to-stand', domain: 'motor', weight: 1.3 },
      { id: 'hand-switch', domain: 'motor', weight: 1.1 },
      { id: 'mirror-the-pose', domain: 'motor', weight: 1.0 },
      { id: 'thumb-touches', domain: 'motor', weight: 0.9 },
      { id: 'trace-shape', domain: 'motor', weight: 0.8 },
      { id: 'answer-with-fingers', domain: 'motor', weight: 0.8 },
      { id: 'warm-up', domain: 'motor', weight: 0.6 },
    ],
  },
  {
    id: 'hearing',
    tests: [
      { id: 'sound-match', domain: 'hearing', weight: 1.1 },
      { id: 'which-tone-first', domain: 'hearing', weight: 1.0 },
    ],
  },
  {
    id: 'eyes',
    tests: [
      { id: 'find-the-fruit', domain: 'attention', weight: 1.0 },
      { id: 'route-recall', domain: 'spatial', weight: 1.0 },
      { id: 'mirror-image', domain: 'spatial', weight: 0.9 },
      { id: 'spot-the-match', domain: 'speed', weight: 0.6 },
      { id: 'colour-word', domain: 'attention', weight: 0.6 },
      { id: 'odd-one-out', domain: 'attention', weight: 0.5 },
    ],
  },
];

/**
 * When an old attempt has no per-game detail, its domain feeds the vectors
 * below with this weight.
 */
const DOMAIN_VECTORS: Record<Domain, Partial<Record<VectorId, number>>> = {
  memory: { cognitive: 1 },
  speed: { cognitive: 1, eyes: 0.5 },
  pattern: { cognitive: 1 },
  attention: { cognitive: 1, eyes: 0.6 },
  logic: { cognitive: 1 },
  language: { cognitive: 1 },
  hearing: { hearing: 1 },
  spatial: { cognitive: 1, eyes: 0.8 },
  motor: { physical: 1 },
};

const GAME_DOMAIN: Record<string, Domain> = {};
const GAME_WEIGHT: Record<string, number> = {};
for (const vector of VECTOR_TESTS) {
  for (const test of vector.tests) {
    GAME_DOMAIN[test.id] = test.domain;
    GAME_WEIGHT[test.id] = Math.max(GAME_WEIGHT[test.id] ?? 0, test.weight);
  }
}

export interface TestStat {
  testId: string;
  domain: Domain;
  /** `game` for a real game id; `domain` for the old domain-only fallback. */
  kind: 'game' | 'domain';
  /** Highest weight of this test in any vector. */
  weight: number;
  /** Recency-weighted accuracy, 0..1. */
  accuracy: number;
  /** Level of the most recent play. */
  level: number;
  /** Recency-weighted number of plays. */
  plays: number;
  /** 0..100: 85% accuracy plus 15% level (same formula as History). */
  score: number;
  /** Level to start the next session of this test. */
  nextLevel: number;
  /** Days since the last play. */
  daysSince: number;
  /** How much this test needs practice now (about 0..1.1). */
  need: number;
}

export interface VectorTestScore {
  testId: string;
  weight: number;
  score: number;
}

export interface VectorReport {
  id: VectorId;
  /** 0..100 weighted score of the tests in this vector; 0 when nothing was played. */
  score: number;
  /** 0..1; rises as more plays build up. */
  confidence: number;
  plays: number;
  tests: VectorTestScore[];
}

export interface VectorSummary {
  vectors: VectorReport[];
  tests: Record<string, TestStat>;
  scores: Partial<Record<VectorId, number>>;
  /**
   * Vector that needs the most care next: the lowest score with enough data,
   * else the least practised one. Null when nothing was played yet.
   */
  focus: VectorId | null;
}

/**
 * How much the level should change for the next day, from the accuracy of the
 * last session in this test.
 *
 * - 90% or better: +1 level (too easy).
 * - 80% to 90%: keep the level (the "just right" zone around 85%).
 * - Under 80%: -1 level (too hard).
 * - After 10+ days away: ease down one level.
 */
export function levelStep(accuracy: number, daysSince = 0): number {
  let step = accuracy >= KEEP_HIGH ? 1 : accuracy < KEEP_LOW ? -1 : 0;
  if (daysSince >= RESTART_DAYS) step = Math.min(step, -1);
  return step;
}

/** Next starting level for one test. */
export function nextLevelFor(accuracy: number, level: number, daysSince = 0): number {
  return clamp(Math.round(level) + levelStep(accuracy, daysSince), 1, 20);
}

interface RawTest {
  testId: string;
  domain: Domain;
  kind: 'game' | 'domain';
  w: number;
  accSum: number;
  levelSum: number;
  lastLevel: number;
  lastMs: number;
}

function testsOf(attempt: AttemptRecord): Array<{ id: string; accuracy: number; level: number }> {
  const raw = attempt.extra?.tests;
  if (raw && typeof raw === 'object') {
    const out: Array<{ id: string; accuracy: number; level: number }> = [];
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as { accuracy?: unknown; level?: unknown };
      out.push({
        id,
        accuracy: clamp(Number(v.accuracy ?? 0), 0, 1),
        level: clamp(Math.round(Number(v.level ?? attempt.level)), 1, 20),
      });
    }
    if (out.length > 0) return out;
  }
  return [
    {
      id: `domain:${attempt.domain}`,
      accuracy: clamp(attempt.accuracy, 0, 1),
      level: clamp(Math.round(attempt.level), 1, 20),
    },
  ];
}

function domainOfTest(testId: string, attempt: AttemptRecord): Domain {
  const known = GAME_DOMAIN[testId];
  if (known) return known;
  if (testId.startsWith('domain:')) {
    const domain = testId.slice('domain:'.length) as Domain;
    if ((DOMAINS as readonly string[]).includes(domain)) return domain;
  }
  return attempt.domain;
}

/**
 * Scores every vector and test from the saved attempts.
 *
 * Each attempt gets a recency weight r = 0.5^(ageInDays / 7). For a test,
 * accuracy and plays are the r-weighted means. Then:
 *   test score   = 100 * (0.85 * accuracy + 0.15 * level / 20)
 *   vector score = sum(weight_t * score_t) / sum(weight_t)
 *   need_t       = (1 - score_t / 100) + 0.35 * min(daysSince, 14) / 14
 * A test that was never played gets need = 0.4, so new games still appear.
 */
export function vectorSummary(attempts: readonly AttemptRecord[], now: Date): VectorSummary {
  const raw = new Map<string, RawTest>();
  for (const attempt of attempts) {
    const t = Date.parse(attempt.completedAt);
    if (!Number.isFinite(t) || t > now.getTime() + 60_000) continue;
    const ageDays = Math.max(0, (now.getTime() - t) / 86_400_000);
    const r = Math.pow(0.5, ageDays / RECENCY_HALF_LIFE_DAYS);
    for (const test of testsOf(attempt)) {
      const kind: 'game' | 'domain' = test.id.startsWith('domain:') ? 'domain' : 'game';
      const cur = raw.get(test.id) ?? {
        testId: test.id,
        domain: domainOfTest(test.id, attempt),
        kind,
        w: 0,
        accSum: 0,
        levelSum: 0,
        lastLevel: test.level,
        lastMs: -Infinity,
      };
      cur.w += r;
      cur.accSum += r * test.accuracy;
      cur.levelSum += r * test.level;
      if (t >= cur.lastMs) {
        cur.lastMs = t;
        cur.lastLevel = test.level;
      }
      raw.set(test.id, cur);
    }
  }

  const tests: Record<string, TestStat> = {};
  for (const [id, r] of raw) {
    if (r.w <= 0) continue;
    const accuracy = clamp(r.accSum / r.w, 0, 1);
    const daysSince = Math.max(0, (now.getTime() - r.lastMs) / 86_400_000);
    const level = clamp(Math.round(r.lastLevel), 1, 20);
    const score = attemptScore(accuracy, level);
    const need =
      (1 - score / 100) + (0.35 * Math.min(daysSince, 14)) / 14 + (daysSince >= RESTART_DAYS ? 0.1 : 0);
    tests[id] = {
      testId: id,
      domain: r.domain,
      kind: r.kind,
      weight: r.kind === 'game' ? GAME_WEIGHT[id] ?? 1 : 1,
      accuracy: round3(accuracy),
      level,
      plays: round3(r.w),
      score,
      nextLevel: nextLevelFor(accuracy, r.lastLevel, daysSince),
      daysSince: round3(daysSince),
      need: round3(need),
    };
  }

  const vectors: VectorReport[] = VECTOR_TESTS.map((def) => {
    const entries: Array<{ stat: TestStat; weight: number }> = [];
    for (const test of def.tests) {
      const stat = tests[test.id];
      if (stat) entries.push({ stat, weight: test.weight });
    }
    for (const domain of DOMAINS) {
      const weight = DOMAIN_VECTORS[domain][def.id];
      if (!weight) continue;
      const stat = tests[`domain:${domain}`];
      if (stat) entries.push({ stat, weight });
    }
    let weightSum = 0;
    let scoreSum = 0;
    let plays = 0;
    for (const entry of entries) {
      weightSum += entry.weight;
      scoreSum += entry.weight * entry.stat.score;
      plays += entry.weight * Math.min(entry.stat.plays, 2);
    }
    return {
      id: def.id,
      score: weightSum > 0 ? clamp(Math.round(scoreSum / weightSum), 0, 100) : 0,
      confidence: weightSum > 0 ? round3(1 - Math.pow(0.5, plays / 4)) : 0,
      plays: round3(plays),
      tests: entries.map((entry) => ({
        testId: entry.stat.testId,
        weight: entry.weight,
        score: entry.stat.score,
      })),
    };
  });

  const scores: Partial<Record<VectorId, number>> = {};
  for (const vector of vectors) scores[vector.id] = vector.score;

  let focus: VectorId | null = null;
  if (Object.keys(tests).length > 0) {
    const withData = vectors.filter((v) => v.confidence > 0);
    if (withData.length > 0) {
      focus = withData.reduce((a, b) => (b.score < a.score ? b : a)).id;
    } else {
      focus = [...vectors].sort((a, b) => a.confidence - b.confidence || a.score - b.score)[0]!.id;
    }
  }

  return { vectors, tests, scores, focus };
}

/**
 * Starting level per skill domain for the next session: the weighted mean of
 * each test's next level, where weaker and less practised tests count more.
 * Domains with no history fall back to `fallback` (3).
 */
export function recommendedLevels(
  attempts: readonly AttemptRecord[],
  now: Date,
  fallback = 3,
): Record<Domain, number> {
  const summary = vectorSummary(attempts, now);
  const groups = new Map<Domain, { w: number; sum: number }>();
  for (const stat of Object.values(summary.tests)) {
    const weight = stat.weight * (0.5 + Math.min(stat.plays, 2));
    const cur = groups.get(stat.domain) ?? { w: 0, sum: 0 };
    cur.w += weight;
    cur.sum += weight * stat.nextLevel;
    groups.set(stat.domain, cur);
  }
  const out = {} as Record<Domain, number>;
  for (const domain of DOMAINS) {
    const group = groups.get(domain);
    out[domain] =
      group && group.w > 0 ? clamp(Math.round(group.sum / group.w), 1, 20) : fallback;
  }
  return out;
}

/** Need value for one test id, with the unseen-test default. */
export function testNeed(summary: VectorSummary, testId: string): number {
  return summary.tests[testId]?.need ?? UNSEEN_NEED;
}
