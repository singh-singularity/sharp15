import type { ReactNode } from 'react';
import type { AdaptiveOptions } from './adaptive';

export type Locale = 'en' | 'hi';

export interface Localized {
  en: string;
  hi: string;
}

export function loc(en: string, hi: string): Localized {
  return { en, hi };
}

export function pickLocale(text: Localized, locale: Locale): string {
  return text[locale];
}

export const DOMAINS = [
  'memory',
  'speed',
  'pattern',
  'attention',
  'logic',
  'language',
  'hearing',
  'spatial',
  'motor',
] as const;

export type Domain = (typeof DOMAINS)[number];

export type InputKind = 'touch' | 'voice' | 'camera' | 'audio';

export type HandPose = 'open' | 'fist' | 'pinch' | 'point' | 'peace';

export interface GameEvent {
  /** 'trial' is one scored attempt. Other types are free-form telemetry. */
  type: string;
  /** Milliseconds on any monotonic clock. Only differences are used. */
  t: number;
  correct?: boolean;
  reactionMs?: number;
  level?: number;
  extra?: Record<string, unknown>;
}

export interface ScoreMeta {
  level: number;
  /** Final level of each skill area after the attempt (mixed games only). */
  levels?: Partial<Record<Domain, number>>;
}

export interface Result {
  /** 0..1 */
  accuracy: number;
  reactionMs: number;
  level: number;
  durationS: number;
  extra?: Record<string, unknown>;
}

export interface ChoiceOption {
  label: Localized;
  emoji?: string;
}

/** A simple multiple-choice round that any platform can render. */
export interface ChoiceRound {
  kind: 'choice';
  display?: string;
  /** Localized version of the display text, when the display is a sentence. */
  displayLocalized?: Localized;
  prompt: Localized;
  options: ChoiceOption[];
  correctIndex: number;
  /** If set, the display is shown alone for this long before the options appear. */
  revealMs?: number;
}

export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  sample<T>(items: readonly T[], count: number): T[];
  chance(probability: number): boolean;
}

export interface GameDefinition<S = unknown> {
  id: string;
  domain: Domain;
  inputs: InputKind[];
  levels: [number, number];
  /** Number of scored trials in one attempt. */
  rounds: number;
  /** A correct answer at or below this reaction time (ms) counts as fast. Default 2500. */
  fastMs?: number;
  /** Level guide changes for this game (for example a faster level check). */
  ladder?: Partial<AdaptiveOptions>;
  title: Localized;
  instructions: Localized;
  /** Pure and deterministic for a given (level, rng, trial). */
  createRound(level: number, rng: Rng, trial: number): S;
  /**
   * For mixed games: the skill area of a trial. The runner reads this before
   * it creates the round, so the round can use that skill area's own ladder.
   */
  domainAt?(trial: number): Domain;
  /**
   * Called after every scored trial, before the next round is made. Games that
   * adapt inside the round (for example the question-bank first test) use this
   * to steer the next question from accuracy and reaction time.
   */
  onAnswer?(trial: number, correct: boolean, reactionMs?: number): void;
  score(events: GameEvent[], meta: ScoreMeta): Result;
  /** Optional adapter so simple/mobile renderers can show the round as a choice card. */
  asChoice?(round: S): ChoiceRound | null;
}

/**
 * The game contract from AGENTS.md. Each app binds its own renderer to a
 * GameDefinition to build the full GameModule (see the games registry in each app).
 */
export type GameModule<S = unknown> = GameDefinition<S> & {
  render(level: number, emit: (event: GameEvent) => void): ReactNode;
};

export type AttemptKind = 'game' | 'voice' | 'move' | 'hearing';

export interface AttemptRecord {
  id: string;
  kind: AttemptKind;
  gameId: string;
  domain: Domain;
  level: number;
  accuracy: number;
  reactionMs: number;
  durationS: number;
  completedAt: string;
  extra?: Record<string, unknown>;
}

export type StepKind = 'warmup' | 'game' | 'dual-task' | 'recap';

/** The games chosen for one Daily Mix by the recommender. */
export interface DailyMixPicks {
  /** One game id for each thinking skill area. */
  thinking?: Partial<Record<Domain, string>>;
  /** Camera exercise game ids, in order (up to four). */
  cameras?: string[];
}

export interface SessionStep {
  kind: StepKind;
  gameId: string;
  domain: Domain | null;
  rounds: number;
  /** For the Daily Mix: which rotation of games and camera rounds this is. */
  variant?: number;
  /** For the Daily Mix: the games the recommender chose for this player. */
  picks?: DailyMixPicks;
}

export interface SessionPlan {
  id: string;
  createdAt: string;
  steps: SessionStep[];
}

export interface SessionRecord {
  id: string;
  startedAt: string;
  completedAt: string | null;
  plan: SessionPlan;
  attemptIds: string[];
  /** Points earned for right answers in this session (optional for old records). */
  points?: number;
}

export interface HearingCheckRecord {
  id: string;
  at: string;
  result: 'fine' | 'see-audiologist';
  snrDb: number;
}

export type RangeKey = '1d' | '7d' | '30d' | 'all';

/** Daily routine that comes before the session, like morning chai. */
export type RoutineAnchor =
  | 'chai'
  | 'breakfast'
  | 'walk'
  | 'lunch'
  | 'tea'
  | 'prayer'
  | 'paper'
  | 'custom';

export type Gender = 'woman' | 'man' | 'other';

export interface UserProfile {
  name: string;
  /** Age in years, when the player shared it during setup. */
  age?: number;
  gender?: Gender;
  locale: Locale;
  textScale: number;
  speechRate: number;
  volume: number;
  createdAt: string;
  cameraConsent: boolean;
  voiceConsent: boolean;
  onboarded: boolean;
  baselineWeekStart?: string;
  /** Routine that comes before the session, shown as a soft cue on Home. */
  routineAnchor?: RoutineAnchor;
  /** The routine in the player's own words when `routineAnchor` is `custom`. */
  routineAnchorText?: string;
}
