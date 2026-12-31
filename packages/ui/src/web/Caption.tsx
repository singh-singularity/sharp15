import type { ReactNode } from 'react';
import { colors, layout, typography } from '../tokens';

export interface CaptionProps {
  children: ReactNode;
  style?: React.CSSProperties;
}

/** Big on-screen text for every spoken line. */
export function Caption({ children, style }: CaptionProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        background: colors.tealSoft,
        color: colors.ink,
        borderLeft: `6px solid ${colors.teal}`,
        borderRadius: layout.radius,
        padding: `${layout.spacing.sm}px ${layout.spacing.md}px`,
        fontSize: typography.sizes.base,
        lineHeight: typography.lineHeight,
        fontWeight: typography.weight.regular,
        fontFamily: typography.fontFamily,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
