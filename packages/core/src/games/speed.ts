import {
  eventDurationS,
  mean,
  presetFor,
  round3,
  scoreTrials,
  trialEvents,
} from '../scoring';
import { loc } from '../types';
import type { ChoiceRound, GameDefinition, Localized } from '../types';
import { makeChoice, option } from './util';

const SPOT_SYMBOLS = ['🍎', '🍋', '🌼', '⭐', '🪔', '🐘', '🚲', '🪁', '🥥', '🌙', '🦜', '🐟'];

/** Flash time gets a little shorter with level, but never below 700 ms. */
export function revealMsFor(level: number): number {
  return Math.max(700, 1400 - level * 35);
}

export const spotTheMatch: GameDefinition<ChoiceRound> = {
  id: 'spot-the-match',
  domain: 'speed',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 8,
  title: loc('Spot the Match', 'जोड़ी पहचानिए'),
  instructions: loc(
    'Look at the picture in the middle. It stays for a short time. Then find the same picture in the four choices.',
    'बीच की तस्वीर देखिए। वह थोड़ी देर दिखती है। फिर चार विकल्पों में वही तस्वीर चुनिए।',
  ),
  createRound(level, rng) {
    const centre = rng.pick(SPOT_SYMBOLS);
    const others = rng.sample(
      SPOT_SYMBOLS.filter((s) => s !== centre),
      3,
    );
    const options = rng.shuffle([centre, ...others]).map((s) => option(s, s));
    return makeChoice(
      loc('Which picture did you see?', 'आपने कौन-सी तस्वीर देखी थी?'),
      options,
      options.findIndex((o) => o.emoji === centre),
      { display: centre, revealMs: revealMsFor(level) },
    );
  },
  asChoice: (round) => round,
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface TargetRound {
  kind: 'target';
  symbol: string;
  isTarget: boolean;
  durationMs: number;
  prompt: Localized;
  tapLabel: Localized;
  skipLabel: Localized;
}

const MARIGOLD = '🌼';
const OTHER_FLOWERS = ['🌹', '🌷', '🌻', '🌺', '🌸', '💐'];

export const quickTap: GameDefinition<TargetRound> = {
  id: 'quick-tap',
  domain: 'speed',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 10,
  // No speed bonus: this game is about noticing, not rushing.
  fastMs: 0,
  title: loc('Quick Tap', 'जल्दी दबाइए'),
  instructions: loc(
    'A flower appears. Tap it if it is the marigold. If it is another flower, tap “Not the marigold”. Take your time.',
    'एक फूल दिखता है। गेंदे का फूल हो तो उसे दबाइए। दूसरा फूल हो तो “यह गेंदा नहीं है” दबाइए। आराम से कीजिए।',
  ),
  createRound(level, rng, trial) {
    const isTarget = trial === 0 ? true : rng.chance(Math.max(0.45, 0.62 - level * 0.01));
    return {
      kind: 'target',
      symbol: isTarget ? MARIGOLD : rng.pick(OTHER_FLOWERS),
      isTarget,
      durationMs: Math.max(1600, 4200 - level * 130),
      prompt: loc('Tap the marigold. Take your time.', 'गेंदा हो तो दबाइए। आराम से।'),
      tapLabel: loc('Tap', 'दबाइए'),
      skipLabel: loc('Not the marigold', 'यह गेंदा नहीं है'),
    };
  },
  asChoice: (round) => ({
    kind: 'choice',
    prompt: round.prompt,
    display: round.symbol,
    options: [option(round.tapLabel), option(round.skipLabel)],
    correctIndex: round.isTarget ? 0 : 1,
  }),
  score(events, meta) {
    const trials = trialEvents(events);
    const correct = trials.filter((e) => e.correct === true).length;
    const targets = trials.filter((e) => e.extra?.isTarget === true);
    const rts = targets
      .filter((e) => e.correct === true && typeof e.reactionMs === 'number')
      .map((e) => e.reactionMs as number);
    const falseTaps = trials.filter((e) => e.extra?.falseTap === true).length;
    return {
      accuracy: trials.length === 0 ? 0 : correct / trials.length,
      reactionMs: rts.length === 0 ? 0 : round3(mean(rts)),
      level: meta.level,
      durationS: eventDurationS(events),
      extra: {
        preset: presetFor(meta.level),
        trials: trials.length,
        correct,
        targets: targets.length,
        hits: targets.filter((e) => e.correct === true).length,
        falseTaps,
      },
    };
  },
};
