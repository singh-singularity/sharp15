import { describe, expect, it } from 'vitest';
import { domainLabel, en, hi, interpolate, strings, t, type StringKey } from '../i18n';

describe('i18n dictionary', () => {
  it('has the same keys in Hindi and English', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort());
  });

  it('has no empty strings in either language', () => {
    for (const locale of ['en', 'hi'] as const) {
      for (const [key, value] of Object.entries(strings[locale])) {
        expect(value.trim().length, `${locale}.${key} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it('Hindi strings are not just copies of English (except brand names)', () => {
    const copied = (Object.keys(en) as StringKey[]).filter(
      (key) => en[key] === hi[key] && !['appName', 'english', 'hindi', 'landingLead'].includes(key),
    );
    // A few short labels (like "हिंदी"/"English"/numbers) may overlap; most must differ.
    expect(copied.length).toBeLessThan(4);
  });

  it('uses Devanagari for Hindi sentences', () => {
    for (const key of ['startSession', 'settingsTitle', 'hearingDisclaimer'] as const) {
      expect(/[\u0900-\u097F]/.test(hi[key])).toBe(true);
    }
  });

  it('interpolates variables', () => {
    expect(t('en', 'hello', { name: 'Meena' })).toBe('Namaste, Meena');
    expect(t('hi', 'hello', { name: 'मीना' })).toBe('नमस्ते, मीना');
    expect(t('en', 'round', { current: 2, total: 8 })).toBe('2 of 8');
    expect(interpolate('No vars here')).toBe('No vars here');
    expect(interpolate('Keep {unknown}', { other: 1 })).toBe('Keep {unknown}');
  });

  it('labels every domain in both languages', () => {
    expect(domainLabel('en', 'memory')).toBe('Memory');
    expect(domainLabel('hi', 'memory')).toBe('याददाश्त');
    expect(domainLabel('hi', 'motor')).toBe('हाथ');
    expect(domainLabel('en', 'hearing')).toBe('Listening');
  });

  it('uses kind feedback wording, never "wrong"', () => {
    expect(en.retryTitle.toLowerCase()).toContain('try another');
    for (const locale of ['en', 'hi'] as const) {
      const text = Object.values(strings[locale]).join(' ').toLowerCase();
      expect(text).not.toContain('wrong');
      expect(text).not.toMatch(/\bgalat\b/);
    }
  });
});
