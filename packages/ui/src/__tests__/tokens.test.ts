import { describe, expect, it } from 'vitest';
import { colors, cssVariables, layout, typography } from '../tokens';
import { contrastRatio, hexToRgb, meetsWcag, relativeLuminance } from '../contrast';

interface TextPair {
  name: string;
  fg: string;
  bg: string;
  level: 'AA' | 'AAA';
}

const TEXT_PAIRS: TextPair[] = [
  { name: 'ink on bg', fg: colors.ink, bg: colors.bg, level: 'AAA' },
  { name: 'ink on surface', fg: colors.ink, bg: colors.surface, level: 'AAA' },
  { name: 'inkSoft on bg', fg: colors.inkSoft, bg: colors.bg, level: 'AAA' },
  { name: 'inkSoft on surface', fg: colors.inkSoft, bg: colors.surface, level: 'AAA' },
  { name: 'teal on bg', fg: colors.teal, bg: colors.bg, level: 'AAA' },
  { name: 'teal on surface', fg: colors.teal, bg: colors.surface, level: 'AAA' },
  { name: 'onTeal on teal', fg: colors.onTeal, bg: colors.teal, level: 'AAA' },
  { name: 'onCoral on coral', fg: colors.onCoral, bg: colors.coral, level: 'AAA' },
  { name: 'coral on bg', fg: colors.coral, bg: colors.bg, level: 'AA' },
  { name: 'coral on surface', fg: colors.coral, bg: colors.surface, level: 'AA' },
  { name: 'ink on coralSoft', fg: colors.ink, bg: colors.coralSoft, level: 'AAA' },
  { name: 'ink on tealSoft', fg: colors.ink, bg: colors.tealSoft, level: 'AAA' },
  { name: 'success on bg', fg: colors.success, bg: colors.bg, level: 'AAA' },
  { name: 'gold on bg', fg: colors.gold, bg: colors.bg, level: 'AAA' },
  { name: 'focus on bg', fg: colors.focus, bg: colors.bg, level: 'AAA' },
];

describe('contrast helpers', () => {
  it('black on white is 21:1 and white on white is 1:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('parses short and long hex colours', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#14212B')).toEqual({ r: 20, g: 33, b: 43 });
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('meetsWcag uses AA 4.5 and AAA 7 for normal text', () => {
    expect(meetsWcag(4.5, 'AA')).toBe(true);
    expect(meetsWcag(3, 'AA')).toBe(false);
    expect(meetsWcag(7, 'AAA')).toBe(true);
    expect(meetsWcag(6.99, 'AAA')).toBe(false);
  });
});

describe('every token text pair passes WCAG AA (most pass AAA)', () => {
  for (const pair of TEXT_PAIRS) {
    it(`${pair.name} (${pair.level})`, () => {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        meetsWcag(ratio, pair.level),
        `${pair.name}: ${ratio.toFixed(2)}:1 is below ${pair.level}`,
      ).toBe(true);
      // AA is the floor for every pair, no exceptions.
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('senior-first layout tokens', () => {
  it('base text is 22pt or more', () => {
    expect(typography.basePt).toBeGreaterThanOrEqual(22);
    expect(typography.sizes.base).toBeGreaterThanOrEqual(22);
    expect(typography.sizes.base).toBe(typography.basePt);
  });

  it('buttons and touch targets are at least 64px', () => {
    expect(layout.minButtonHeight).toBeGreaterThanOrEqual(64);
    expect(layout.touchTarget).toBeGreaterThanOrEqual(64);
  });

  it('at most two primary actions per screen', () => {
    expect(layout.maxPrimaryActions).toBe(2);
  });

  it('background is a warm off-white and accent is coral', () => {
    const bg = hexToRgb(colors.bg);
    expect(bg.r).toBeGreaterThan(bg.b); // warm: more red than blue
    expect(bg.r).toBeGreaterThan(240); // off-white
    const coral = hexToRgb(colors.coral);
    expect(coral.r).toBeGreaterThan(coral.g * 2);
    expect(coral.r).toBeGreaterThan(coral.b * 3);
  });

  it('exposes CSS variables for web theming', () => {
    expect(cssVariables()).toContain('--s15-base:22px');
    expect(cssVariables()).toContain('--s15-button:64px');
  });
});
