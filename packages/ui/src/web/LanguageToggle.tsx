import { colors, layout, typography } from '../tokens';

export interface LanguageToggleProps {
  locale: 'en' | 'hi';
  onChange: (locale: 'en' | 'hi') => void;
  labels?: { en: string; hi: string };
  /** Accessible group label, e.g. "Language". */
  groupLabel?: string;
}

export function LanguageToggle({
  locale,
  onChange,
  labels = { en: 'English', hi: 'हिंदी' },
  groupLabel = 'Language',
}: LanguageToggleProps) {
  const options: Array<{ key: 'en' | 'hi'; label: string }> = [
    { key: 'en', label: labels.en },
    { key: 'hi', label: labels.hi },
  ];
  return (
    <div role="group" aria-label={groupLabel} style={{ display: 'inline-flex', gap: layout.spacing.xs }}>
      {options.map((option) => {
        const active = option.key === locale;
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.key)}
            aria-pressed={active}
            style={{
              minHeight: layout.minButtonHeight,
              minWidth: 96,
              padding: '8px 20px',
              fontSize: typography.sizes.base,
              fontWeight: typography.weight.bold,
              fontFamily: typography.fontFamily,
              borderRadius: layout.radius,
              border: `${layout.borderWidth}px solid ${colors.teal}`,
              background: active ? colors.teal : colors.surface,
              color: active ? colors.onTeal : colors.teal,
              cursor: 'pointer',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
