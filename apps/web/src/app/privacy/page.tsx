'use client';

import Link from 'next/link';
import { Card, layout } from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page } from '@/components/AppHeader';

function PrivacyInner() {
  const { tr } = useApp();
  const body = [
    tr('privacyBody1'),
    tr('privacyBody2'),
    tr('privacyBody3'),
    tr('privacyBody4'),
    tr('privacyBody5'),
  ];
  return (
    <Page>
      <AppHeader backHref="/play" title={tr('privacyLink')} />
      <main data-testid="privacy">
        <Card>
          <h1 style={{ fontSize: 34 }}>{tr('privacyTitle')}</h1>
          {body.map((text, i) => (
            <p key={i} style={{ fontSize: 22, marginBottom: layout.spacing.md }}>
              {text}
            </p>
          ))}
          <p style={{ fontSize: 20 }}>
            <Link href="/settings">{tr('settingsTitle')}</Link>
          </p>
        </Card>
      </main>
    </Page>
  );
}

export default function PrivacyPage() {
  return (
    <AppProvider>
      <PrivacyInner />
    </AppProvider>
  );
}
