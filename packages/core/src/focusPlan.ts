import { vectorSummary } from './vectors';
import { BANK_TYPES, BANK_GAME_BY_ID, bankType } from './questionBank';
import { GAME_BY_ID } from './registry';
import { loc } from './types';
import type { AttemptRecord, Domain, Localized } from './types';

/** One of the five things the player should give extra focus. */
export interface FocusItem {
  id: string;
  domain: Domain;
  title: Localized;
  /** Short, kind reason based on recent accuracy. */
  reason: Localized;
  /** 0–100 recent score. */
  score: number;
  level: number;
  need: number;
  played: boolean;
}

/** One day of the next seven days. */
export interface PlanDay {
  dayOffset: number;
  /** Two focus items chosen from the five. */
  focusIds: string[];
  focusTitles: Localized[];
  minutes: number;
}

export interface FocusPlan {
  focus: FocusItem[];
  days: PlanDay[];
}

const DOMAIN_TITLES: Record<Domain, Localized> = {
  memory: loc('Memory', 'याददाश्त'),
  speed: loc('Speed', 'रफ़्तार'),
  pattern: loc('Pattern', 'क्रम'),
  attention: loc('Attention', 'ध्यान'),
  logic: loc('Logic', 'तर्क'),
  language: loc('Words', 'शब्द'),
  hearing: loc('Listening', 'सुनना'),
  spatial: loc('Spatial', 'आकृति'),
  motor: loc('Hands & body', 'हाथ और शरीर'),
};

function titleFor(testId: string): Localized | null {
  if (GAME_BY_ID.has(testId)) return GAME_BY_ID.get(testId)!.title;
  if (BANK_GAME_BY_ID.has(testId)) return BANK_GAME_BY_ID.get(testId)!.title;
  if (BANK_TYPES.some((t) => t.id === testId)) return bankType(testId as (typeof BANK_TYPES)[number]['id']).title;
  if (testId.startsWith('domain:')) {
    const domain = testId.slice('domain:'.length) as Domain;
    return DOMAIN_TITLES[domain] ?? null;
  }
  return null;
}

function reasonFor(played: boolean, accuracy: number): Localized {
  if (!played) {
    return loc(
      'Not practised yet. A short round will start your level.',
      'अभी अभ्यास नहीं हुआ। एक छोटा दौर आपका स्तर तय करेगा।',
    );
  }
  const pct = Math.round(accuracy * 100);
  if (accuracy < 0.8) {
    return loc(
      `Right answers: ${pct}%. A little more practice will help.`,
      `सही जवाब: ${pct}%। थोड़ा और अभ्यास मदद करेगा।`,
    );
  }
  if (accuracy < 0.9) {
    return loc(
      `Right answers: ${pct}%. Almost there. Keep the level steady.`,
      `सही जवाब: ${pct}%। बहुत पास हैं। स्तर बनाए रखिए।`,
    );
  }
  return loc(
    `Right answers: ${pct}%. Strong. We will raise the level a little.`,
    `सही जवाब: ${pct}%। बढ़िया। हम स्तर थोड़ा बढ़ाएँगे।`,
  );
}

const STARTER_IDS: readonly string[] = [
  'number-recall',
  'quick-maths',
  'bank-opposites',
  'number-series',
  'tap-in-order',
];

/**
 * Build the five focus items and the 7-day plan from recent attempts.
 * Seen tests are ranked by need (weak or long unseen first). When fewer
 * than five are known, starter areas fill the list so the plan is never empty.
 * Each day picks two focus items in a rotating pattern, 15 minutes a day.
 */
export function buildFocusPlan(attempts: readonly AttemptRecord[], now: Date): FocusPlan {
  const summary = vectorSummary(attempts, now);
  const seen: Array<FocusItem & { key: string }> = [];
  for (const stat of Object.values(summary.tests)) {
    const title = titleFor(stat.testId);
    if (!title) continue;
    const key = title.en;
    if (seen.some((s) => s.key === key)) continue;
    // Skip the old domain-only fallback when a real game/test exists.
    const played = stat.kind === 'game';
    seen.push({
      id: stat.testId,
      key,
      domain: stat.domain,
      title,
      reason: reasonFor(played, stat.accuracy),
      score: stat.score,
      level: stat.nextLevel,
      need: stat.need,
      played,
    });
  }
  seen.sort((a, b) => b.need - a.need || a.score - b.score || b.level - a.level);

  const focus: FocusItem[] = seen.slice(0, 5).map(({ key: _key, ...item }) => item);
  for (const id of STARTER_IDS) {
    if (focus.length >= 5) break;
    if (focus.some((f) => f.id === id)) continue;
    const title = titleFor(id);
    if (!title || focus.some((f) => f.title.en === title.en)) continue;
    focus.push({
      id,
      domain: id === 'tap-in-order' ? 'attention' : domainForStarter(id),
      title,
      reason: reasonFor(false, 0),
      score: 0,
      level: 6,
      need: 0.4,
      played: false,
    });
  }
  // Final filler, in case a starter title was already in the list.
  for (const type of BANK_TYPES) {
    if (focus.length >= 5) break;
    if (focus.some((f) => f.title.en === type.title.en)) continue;
    focus.push({
      id: type.id,
      domain: type.domain,
      title: type.title,
      reason: reasonFor(false, 0),
      score: 0,
      level: 6,
      need: 0.4,
      played: false,
    });
  }

  const days: PlanDay[] = Array.from({ length: 7 }, (_, dayOffset) => {
    const first = focus[(dayOffset * 2) % focus.length]!;
    let second = focus[(dayOffset * 2 + 1) % focus.length]!;
    if (second.id === first.id) second = focus[(dayOffset * 2 + 2) % focus.length]!;
    return {
      dayOffset,
      focusIds: [first.id, second.id],
      focusTitles: [first.title, second.title],
      minutes: 15,
    };
  });

  return { focus, days };
}

function domainForStarter(id: string): Domain {
  if (id === 'number-recall') return 'memory';
  if (id === 'quick-maths') return 'logic';
  if (id === 'bank-opposites') return 'language';
  if (id === 'number-series') return 'pattern';
  return 'attention';
}
