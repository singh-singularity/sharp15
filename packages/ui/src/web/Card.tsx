import type { CSSProperties, ReactNode } from 'react';
import { colors, layout } from '../tokens';

export interface CardProps {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  label?: string;
  testId?: string;
}

export function Card({ children, style, className, label, testId }: CardProps) {
  return (
    <section
      aria-label={label}
      data-testid={testId}
      className={className}
      style={{
        background: colors.surface,
        border: `${layout.borderWidth}px solid ${colors.border}`,
        borderRadius: layout.radiusLarge,
        padding: layout.spacing.lg,
        boxShadow: '0 10px 26px rgba(20, 33, 43, 0.07)',
        ...style,
      }}
    >
      {children}
    </section>
  );
}
