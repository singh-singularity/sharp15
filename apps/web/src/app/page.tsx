'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LanguageToggle, colors, layout } from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { GoogleAccount } from '@/components/GoogleAccount';
import { Flame } from '@/components/Flame';

const FEATURES = [
  { title: 'feature1Title', body: 'feature1Body', icon: '▶️', tint: '#e7f4ef' },
  { title: 'feature4Title', body: 'feature4Body', icon: '🧠', tint: '#fff1d6' },
  { title: 'feature2Title', body: 'feature2Body', icon: '🤚', tint: '#fde8df' },
  { title: 'feature3Title', body: 'feature3Body', icon: '🗣️', tint: '#e9ecfb' },
] as const;

function LandingInner() {
  const router = useRouter();
  const { locale, tr, updateProfile, startDemo } = useApp();
  const openDemo = async () => {
    await startDemo();
    router.push('/play');
  };
  return (
    <main data-testid="landing" className="s15-page" style={{ paddingTop: 24, paddingBottom: 64 }}>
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
        <span className="gj-brand">
          <span className="gj-logo" aria-hidden="true">
            🔥
          </span>
          <span style={{ fontSize: 32, fontWeight: 800, color: colors.teal }}>{tr('appName')}</span>
        </span>
        <LanguageToggle
          locale={locale}
          onChange={(next) => updateProfile({ locale: next })}
          labels={{ en: tr('english'), hi: tr('hindi') }}
          groupLabel={tr('language')}
        />
      </header>

      <section className="gj-landing-hero">
        <div className="gj-landing-badge">
          <span aria-hidden="true">🌼</span> {tr('landingBadge')}
        </div>
        <div className="gj-landing-grid">
          <div>
            <h1>{tr('landingHeadline')}</h1>
            <p style={{ fontSize: 24, color: 'rgba(255,255,255,0.92)', marginBottom: 22 }}>
              {tr('landingLead')}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 460 }}>
              <Link
                href="/play"
                data-testid="landing-start"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  minHeight: 86,
                  padding: '14px 28px',
                  borderRadius: layout.radius,
                  background: 'linear-gradient(135deg, #ffd166 0%, #ffab2e 100%)',
                  color: '#2b1600',
                  fontSize: 28,
                  fontWeight: 800,
                  textDecoration: 'none',
                  textAlign: 'center',
                  boxShadow: '0 6px 0 #b87614, 0 14px 26px rgba(0,0,0,0.2)',
                }}
              >
                ▶ {tr('landingCta')}
              </Link>
              <button
                type="button"
                onClick={() => void openDemo()}
                data-testid="landing-demo"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: layout.minButtonHeight,
                  padding: '12px 24px',
                  borderRadius: layout.radius,
                  border: '2px solid rgba(255,255,255,0.55)',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#ffffff',
                  fontSize: 22,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✨ {tr('landingDemo')}
              </button>
              <Link
                href="/caregiver"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: layout.minButtonHeight,
                  padding: '12px 24px',
                  borderRadius: layout.radius,
                  border: '2px solid rgba(255,255,255,0.55)',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#ffffff',
                  fontSize: 22,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                {tr('landingCaregiver')}
              </Link>
              <GoogleAccount testIdPrefix="landing-google" />
            </div>
          </div>
          <div className="gj-landing-art" aria-hidden="true">
            <Flame size={92} lit title={undefined} />
            <div>
              <div className="gj-landing-art-num">7</div>
              <div style={{ fontSize: 18, fontWeight: 700, opacity: 0.9 }}>{tr('daysLabel')}</div>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label={tr('landingWhyTitle')}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 16,
          marginBottom: layout.spacing.xl,
        }}
      >
        {FEATURES.map((feature) => (
          <div
            key={feature.title}
            className="gj-feature"
            style={{ background: `linear-gradient(160deg, #fffdf8 0%, ${feature.tint} 100%)` }}
          >
            <div className="gj-feature-icon" aria-hidden="true">
              {feature.icon}
            </div>
            <h2 style={{ fontSize: 26, marginBottom: 8 }}>{tr(feature.title)}</h2>
            <p style={{ fontSize: 22, color: colors.inkSoft, marginBottom: 0 }}>{tr(feature.body)}</p>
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
