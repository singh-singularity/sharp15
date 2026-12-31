import type { CSSProperties, ReactNode } from 'react';
import { colors, layout, typography } from '../tokens';

export interface BigButtonProps {
  label: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  icon?: ReactNode;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: CSSProperties;
  testId?: string;
  ariaLabel?: string;
  type?: 'button' | 'submit';
}

/** Large senior-friendly button: at least 64px tall, 22px text, high contrast. */
export function BigButton({
  label,
  onClick,
  variant = 'primary',
  icon,
  disabled = false,
  fullWidth = false,
  style,
  testId,
  ariaLabel,
  type = 'button',
}: BigButtonProps) {
  const palette =
    variant === 'primary'
      ? { bg: colors.teal, fg: colors.onTeal, border: colors.teal }
      : variant === 'secondary'
        ? { bg: colors.surface, fg: colors.teal, border: colors.teal }
        : { bg: 'transparent', fg: colors.teal, border: 'transparent' };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      aria-label={ariaLabel}
      className="s15-btn"
      style={{
        minHeight: layout.minButtonHeight,
        minWidth: layout.touchTarget,
        width: fullWidth ? '100%' : undefined,
        padding: '12px 28px',
        fontSize: typography.sizes.base,
        fontWeight: typography.weight.bold,
        fontFamily: typography.fontFamily,
        lineHeight: 1.25,
        borderRadius: layout.radius,
        border: `${layout.borderWidth}px solid ${palette.border}`,
        background: palette.bg,
        color: palette.fg,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: layout.spacing.sm,
        textAlign: 'center',
        ...style,
      }}
    >
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </button>
  );
}
