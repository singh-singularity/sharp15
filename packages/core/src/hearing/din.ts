import { clamp } from '../scoring';
import type { Rng } from '../types';

/**
 * Digits-in-Noise screening. It is a screening only and never a diagnosis.
 * Three spoken digits are presented over background noise. Noise goes up
 * after a correct triplet and down after a miss. The result is either
 * "fine" or "see-audiologist".
 */
export const DIN_CONFIG = {
  triplets: 6,
  startSnrDb: 0,
  stepDownDb: 2,
  stepUpDb: 2,
  minSnrDb: -12,
  maxSnrDb: 12,
  /** Threshold at or below this SNR counts as "fine". */
  passThresholdDb: -6,
  digitsPerTriplet: 3,
};

export interface DinTrial {
  snrDb: number;
  /** True only when all three digits were heard in the right order. */
  correct: boolean;
  heard: string;
}

export interface DinOutcome {
  /** Estimated speech-in-noise threshold in dB SNR. Lower is better. */
  snrDb: number;
  result: 'fine' | 'see-audiologist';
  disclaimer: true;
}

export function generateDigits(rng: Rng): number[] {
  const digits: number[] = [];
  for (let i = 0; i < DIN_CONFIG.digitsPerTriplet; i++) digits.push(rng.int(0, 9));
  return digits;
}

export function dinSnrForTrial(trialIndex: number, previous: readonly DinTrial[]): number {
  let snr = DIN_CONFIG.startSnrDb;
  for (let i = 0; i < trialIndex; i++) {
    const t = previous[i];
    if (!t) break;
    snr = t.correct ? snr - DIN_CONFIG.stepDownDb : snr + DIN_CONFIG.stepUpDb;
    snr = clamp(snr, DIN_CONFIG.minSnrDb, DIN_CONFIG.maxSnrDb);
  }
  return snr;
}

export function nextDinSnr(trial: DinTrial): number {
  const next = trial.correct
    ? trial.snrDb - DIN_CONFIG.stepDownDb
    : trial.snrDb + DIN_CONFIG.stepUpDb;
  return clamp(next, DIN_CONFIG.minSnrDb, DIN_CONFIG.maxSnrDb);
}

export function evaluateDin(trials: readonly DinTrial[]): DinOutcome {
  if (trials.length === 0) {
    return { snrDb: DIN_CONFIG.startSnrDb, result: 'see-audiologist', disclaimer: true };
  }
  const reversals: number[] = [];
  for (let i = 1; i < trials.length; i++) {
    const prev = trials[i - 1]!;
    const cur = trials[i]!;
    if (prev.correct !== cur.correct) reversals.push(cur.snrDb);
  }
  let threshold: number;
  if (reversals.length >= 2) {
    const last = reversals.slice(-2);
    threshold = (last[0]! + last[1]!) / 2;
  } else if (reversals.length === 1) {
    threshold = reversals[0]!;
  } else {
    threshold = trials[trials.length - 1]!.snrDb;
  }
  threshold = Math.round(threshold * 10) / 10;
  return {
    snrDb: threshold,
    result: threshold <= DIN_CONFIG.passThresholdDb ? 'fine' : 'see-audiologist',
    disclaimer: true,
  };
}

export const DIN_DISCLAIMER = {
  en: 'This is a hearing screening, not a diagnosis. Only a hearing professional can test your hearing.',
  hi: 'यह सुनने की जाँच है, कोई निदान नहीं। सुनने की पूरी जाँच केवल योग्य विशेषज्ञ ही कर सकते हैं।',
};

export const DIN_RESULT_TEXT = {
  fine: {
    en: 'Your screening result looks fine. Repeat it next month.',
    hi: 'आपकी जाँच का नतीजा ठीक लगता है। अगले महीने फिर जाँचिए।',
  },
  'see-audiologist': {
    en: 'Please show this result to a hearing professional. It may be nothing, but a check is wise.',
    hi: 'कृपया यह नतीजा किसी सुनने के विशेषज्ञ को दिखाइए। चिंता की बात न भी हो, तो भी जाँच कराना अच्छा है।',
  },
};
