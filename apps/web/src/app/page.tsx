'use client';

import Link from 'next/link';
import {
  LanguageToggle,
  colors,
  layout,
} from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { GoogleAccount } from '@/components/GoogleAccount';

const FEATURES = [
  { title: 'feature1Title', body: 'feature1Body', icon: '⏱️' },
  { title: 'feature2Title', body: 'feature2Body', icon: '🤚' },
  { title: 'feature3Title', body: 'feature3Body', icon: '🗣️' },
] as const;

function LandingInner() {
  const { locale, tr, updateProfile } = useApp();
  return (
    <main
      data-testid="landing"
      className="s15-page"
      style={{ paddingTop: 24, paddingBottom: 64 }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: layout.spacing.lg,
        }}
      >
        <span style={{ fontSize: 32, fontWeight: 800, color: colors.teal }}>
          {tr('appName')}
        </span>
        <LanguageToggle
          locale={locale}
          onChange={(next) => updateProfile({ locale: next })}
          labels={{ en: tr('english'), hi: tr('hindi') }}
          groupLabel={tr('language')}
        />
      </header>

      <section style={{ marginBottom: layout.spacing.xl }}>
        <h1 style={{ fontSize: 46, color: colors.ink, marginBottom: 12 }}>{tr('appName')}</h1>
        <p style={{ fontSize: 28, fontWeight: 700, color: colors.ink, marginBottom: 12 }}>
          {tr('tagline')}
        </p>
        <p style={{ fontSize: 24, color: colors.inkSoft, marginBottom: 24 }}>{tr('landingLead')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 460 }}>
          <Link
            href="/play"
            data-testid="landing-start"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              minHeight: 84,
              padding: '14px 28px',
              borderRadius: layout.radius,
              background: colors.teal,
              color: colors.onTeal,
              fontSize: 28,
              fontWeight: 700,
              textDecoration: 'none',
              textAlign: 'center',
            }}
          >
            ▶ {tr('landingCta')}
          </Link>
          <Link
            href="/caregiver"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: layout.minButtonHeight,
              padding: '12px 24px',
              borderRadius: layout.radius,
              border: `2px solid ${colors.teal}`,
              background: colors.surface,
              color: colors.teal,
              fontSize: 22,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            {tr('landingCaregiver')}
          </Link>
          <GoogleAccount testIdPrefix="landing-google" />
        </div>
      </section>

      <section className="s15-grid-2" style={{ marginBottom: layout.spacing.xl }}>
        {FEATURES.map((feature) => (
          <div
            key={feature.title}
            style={{
              background: colors.surface,
              border: `2px solid ${colors.border}`,
              borderRadius: layout.radiusLarge,
              padding: layout.spacing.lg,
            }}
          >
            <div aria-hidden="true" style={{ fontSize: 40, marginBottom: 8 }}>
              {feature.icon}
            </div>
            <h2 style={{ fontSize: 26, marginBottom: 8 }}>{tr(feature.title)}</h2>
            <p style={{ fontSize: 22, color: colors.inkSoft, marginBottom: 0 }}>
              {tr(feature.body)}
            </p>
          </div>
        ))}
      </section>

      <section
        data-testid="landing-honest"
        style={{
          background: colors.coralSoft,
          border: `2px solid ${colors.coral}`,
          borderRadius: layout.radiusLarge,
          padding: layout.spacing.lg,
          marginBottom: layout.spacing.xl,
        }}
      >
        <p style={{ fontSize: 22, color: colors.ink, marginBottom: 0 }}>{tr('landingHonest')}</p>
      </section>

      <footer
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          fontSize: 20,
          color: colors.inkSoft,
        }}
      >
        <span>{tr('footerNote')}</span>
        <Link href="/privacy" style={{ fontSize: 20, fontWeight: 700 }}>
          {tr('privacyLink')}
        </Link>
      </footer>
    </main>
  );
}

export default function LandingPage() {
  return (
    <AppProvider>
      <LandingInner />
    </AppProvider>
  );
}
