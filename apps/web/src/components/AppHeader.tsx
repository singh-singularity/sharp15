'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { colors, layout, LanguageToggle } from '@sharp15/ui/web';
import { useApp } from './AppContext';

/** True when a profile exists; otherwise sends the visitor to onboarding at /play. */
export function useRequireProfile(): boolean {
  const { ready, state } = useApp();
  const router = useRouter();
  const onboarded = Boolean(state.profile?.onboarded);
  useEffect(() => {
    if (ready && !onboarded) router.replace('/play');
  }, [ready, onboarded, router]);
  return ready && onboarded;
}

export function AppHeader({
  title,
  backHref,
  right,
}: {
  title?: string;
  backHref?: string;
  right?: ReactNode;
}) {
  const { locale, updateProfile, tr } = useApp();
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: layout.spacing.sm,
        flexWrap: 'wrap',
        marginBottom: layout.spacing.lg,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: layout.spacing.sm }}>
        {backHref ? (
          <Link
            href={backHref}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: layout.touchTarget,
              padding: '8px 16px',
              borderRadius: layout.radius,
              border: `2px solid ${colors.border}`,
              background: colors.surface,
              color: colors.teal,
              fontWeight: 700,
              textDecoration: 'none',
              fontSize: 20,
            }}
          >
            ← {tr('back')}
          </Link>
        ) : null}
        <Link
          href="/play"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 28,
            fontWeight: 700,
            color: colors.teal,
            textDecoration: 'none',
          }}
        >
          <span className="gj-logo" aria-hidden="true" style={{ width: 38, height: 38, fontSize: 20, borderRadius: 12 }}>
            🔥
          </span>
          {title ?? tr('appName')}
        </Link>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: layout.spacing.sm }}>
        {right}
        <LanguageToggle
          locale={locale}
          onChange={(next) => updateProfile({ locale: next })}
          labels={{ en: tr('english'), hi: tr('hindi') }}
          groupLabel={tr('language')}
        />
      </div>
    </header>
  );
}

export function Page({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const scale = state.profile?.textScale ?? 1;
  return (
    <main className="s15-page" style={{ zoom: scale }}>
      {children}
    </main>
  );
}
