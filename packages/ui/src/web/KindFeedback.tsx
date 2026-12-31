import { colors, layout, typography } from '../tokens';

export interface KindFeedbackProps {
  kind: 'correct' | 'retry';
  message: string;
  title?: string;
}

/**
 * Kind feedback only: a green ring and praise, or a warm gold ring and
 * "Let's try another". Never a red cross, never the word "wrong".
 */
export function KindFeedback({ kind, message, title }: KindFeedbackProps) {
  const correct = kind === 'correct';
  const accent = correct ? colors.success : colors.gold;
  const soft = correct ? colors.tealSoft : colors.coralSoft;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: layout.spacing.md,
        background: soft,
        border: `${layout.borderWidth}px solid ${accent}`,
        borderRadius: layout.radiusLarge,
        padding: layout.spacing.md,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          border: `6px solid ${accent}`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 28,
          color: accent,
          flexShrink: 0,
          background: colors.surface,
        }}
      >
        {correct ? '✓' : '♥'}
      </span>
      <div>
        {title ? (
          <div style={{ fontSize: typography.sizes.large, fontWeight: 700, color: colors.ink }}>
            {title}
          </div>
        ) : null}
        <div style={{ fontSize: typography.sizes.base, color: colors.ink }}>{message}</div>
      </div>
    </div>
  );
}
