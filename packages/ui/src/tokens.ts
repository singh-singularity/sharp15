/**
 * Sharp15 design tokens. Senior-first: warm off-white, deep teal, coral accent,
 * 22pt base text, 64px buttons. Contrast is checked in tokens.test.ts.
 */
export const colors = {
  /** Warm off-white page background. */
  bg: '#FAF6EE',
  surface: '#FFFDF8',
  ink: '#14212B',
  inkSoft: '#33424A',
  teal: '#07403F',
  tealSoft: '#DCEDEA',
  onTeal: '#FFFFFF',
  coral: '#9A3218',
  coralSoft: '#FBE7DF',
  onCoral: '#FFFFFF',
  border: '#D9CFBC',
  focus: '#6B240D',
  success: '#14522C',
  gold: '#6E4700',
} as const;

export type ColorName = keyof typeof colors;

export const typography = {
  /** Base font size in points (22pt minimum). */
  basePt: 22,
  sizes: {
    small: 18,
    base: 22,
    large: 28,
    xl: 36,
    huge: 52,
  },
  lineHeight: 1.45,
  fontFamily:
    "'Segoe UI', system-ui, -apple-system, 'Noto Sans Devanagari', 'Nirmala UI', Roboto, Arial, sans-serif",
  weight: {
    regular: 500,
    bold: 700,
  },
} as const;

export const layout = {
  /** Every button is at least 64px tall. */
  minButtonHeight: 64,
  touchTarget: 64,
  radius: 16,
  radiusLarge: 24,
  borderWidth: 2,
  focusRing: 4,
  maxPrimaryActions: 2,
  contentMaxWidth: 720,
  spacing: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
} as const;

export const tokens = { colors, typography, layout } as const;

/** CSS custom properties string, used by the web app for simple theming. */
export function cssVariables(): string {
  return [
    `--s15-bg:${colors.bg}`,
    `--s15-surface:${colors.surface}`,
    `--s15-ink:${colors.ink}`,
    `--s15-ink-soft:${colors.inkSoft}`,
    `--s15-teal:${colors.teal}`,
    `--s15-coral:${colors.coral}`,
    `--s15-focus:${colors.focus}`,
    `--s15-base:${typography.sizes.base}px`,
    `--s15-button:${layout.minButtonHeight}px`,
  ].join(';');
}
