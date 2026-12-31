import type { CSSProperties, ReactNode } from 'react';
import { colors, layout, typography } from '../tokens';

export interface SpokenTextProps {
  text: string;
  children?: ReactNode;
  onSpeak: (text: string) => void;
  /** Accessible name of the speaker button, e.g. "Read aloud". */
  speakLabel: string;
  speaking?: boolean;
  as?: 'p' | 'h1' | 'h2' | 'h3' | 'span' | 'div';
  size?: keyof typeof typography.sizes;
  color?: string;
  style?: CSSProperties;
}

/** Text that can always be read aloud with one tap (text + speaker button). */
export function SpokenText({
  text,
  children,
  onSpeak,
  speakLabel,
  speaking = false,
  as = 'p',
  size = 'base',
  color = colors.ink,
  style,
}: SpokenTextProps) {
  const Tag = as;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: layout.spacing.sm, ...style }}>
      <Tag
        style={{
          margin: 0,
          flex: 1,
          fontSize: typography.sizes[size],
          lineHeight: typography.lineHeight,
          fontWeight: as === 'h1' || as === 'h2' ? typography.weight.bold : typography.weight.regular,
          color,
          fontFamily: typography.fontFamily,
        }}
      >
        {children ?? text}
      </Tag>
      <button
        type="button"
        onClick={() => onSpeak(text)}
        aria-label={speakLabel}
        title={speakLabel}
        style={{
          minWidth: layout.touchTarget,
          minHeight: layout.touchTarget,
          borderRadius: layout.radius,
          border: `${layout.borderWidth}px solid ${colors.border}`,
          background: speaking ? colors.tealSoft : colors.surface,
          fontSize: typography.sizes.large,
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        <span aria-hidden="true">🔊</span>
      </button>
    </div>
  );
}
