import { describe, expect, it } from 'vitest';
import {
  DIN_CONFIG,
  DIN_DISCLAIMER,
  DIN_RESULT_TEXT,
  dinSnrForTrial,
  evaluateDin,
  generateDigits,
  nextDinSnr,
  type DinTrial,
} from '../hearing/din';
import { createRng } from '../rng';

function simulate(thresholdDb: number, seed: number): DinTrial[] {
  // A listener hears a triplet correctly when the SNR is at or above their threshold.
  const rng = createRng(seed);
  const trials: DinTrial[] = [];
  let snr = DIN_CONFIG.startSnrDb;
  for (let i = 0; i < DIN_CONFIG.triplets; i++) {
    const digits = generateDigits(rng).join('');
    const correct = snr >= thresholdDb;
    trials.push({ snrDb: snr, correct, heard: correct ? digits : '000' });
    snr = nextDinSnr(trials[trials.length - 1]!);
  }
  return trials;
}

describe('Digits-in-Noise screening', () => {
  it('generates three digits per triplet', () => {
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) {
      const digits = generateDigits(rng);
      expect(digits).toHaveLength(3);
      for (const d of digits) {
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThanOrEqual(9);
      }
    }
  });

  it('noise goes up after a correct answer and down after a miss', () => {
    expect(nextDinSnr({ snrDb: 0, correct: true, heard: '123' })).toBe(-2);
    expect(nextDinSnr({ snrDb: 0, correct: false, heard: '' })).toBe(2);
    expect(nextDinSnr({ snrDb: DIN_CONFIG.minSnrDb, correct: true, heard: '' })).toBe(DIN_CONFIG.minSnrDb);
    expect(nextDinSnr({ snrDb: DIN_CONFIG.maxSnrDb, correct: false, heard: '' })).toBe(DIN_CONFIG.maxSnrDb);
  });

  it('a person with normal hearing screens as "fine"', () => {
    const first = evaluateDin(simulate(-10, 11));
    expect(first.result).toBe('fine');
    expect(first.snrDb).toBeLessThanOrEqual(DIN_CONFIG.passThresholdDb);
    expect(first.disclaimer).toBe(true);
  });

  it('a person with hearing difficulty screens as "see-audiologist"', () => {
    const outcome = evaluateDin(simulate(4, 11));
    expect(outcome.result).toBe('see-audiologist');
    expect(outcome.snrDb).toBeGreaterThan(DIN_CONFIG.passThresholdDb);
  });

  it('two repeat checks on the same person agree within 2 dB', () => {
    for (const threshold of [-12, -8, -4, 0, 4, 8]) {
      const a = evaluateDin(simulate(threshold, 100));
      const b = evaluateDin(simulate(threshold, 200));
      expect(Math.abs(a.snrDb - b.snrDb)).toBeLessThanOrEqual(2);
      expect(a.result).toBe(b.result);
    }
  });

  it('is deterministic for the same seed and never returns more than two results', () => {
    expect(evaluateDin(simulate(-2, 5))).toEqual(evaluateDin(simulate(-2, 5)));
    expect(Object.keys(DIN_RESULT_TEXT)).toEqual(['fine', 'see-audiologist']);
    expect(DIN_DISCLAIMER.en).toContain('not a diagnosis');
    expect(DIN_DISCLAIMER.hi).toContain('निदान');
  });

  it('the SNR schedule is reproducible from previous trials', () => {
    const trials = simulate(-4, 9);
    for (let i = 0; i < trials.length; i++) {
      expect(dinSnrForTrial(i, trials)).toBe(trials[i]!.snrDb);
    }
  });
});
