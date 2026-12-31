'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  aggregateByDomain,
  compositeScore,
  currentStreak,
  dailySeries,
  vectorSummary,
  type RangeKey,
} from '@sharp15/core';
import {
  BigButton,
  Card,
  colors,
  domainLabel,
  layout,
  vectorLabel,
  type KnownDomain,
  type Locale,
  type StringKey,
} from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page, useRequireProfile } from '@/components/AppHeader';
import { BarChart } from '@/components/BarChart';

const RANGE_LABEL: Record<RangeKey, StringKey> = {
  '1d': 'today',
  '7d': 'd7',
  '30d': 'd30',
  all: 'allTime',
};

const RANGE_ORDER: RangeKey[] = ['1d', '7d', '30d', 'all'];

function dayLabel(dateKey: string, range: RangeKey, locale: Locale): string {
  const date = new Date(`${dateKey}T12:00:00`);
  if (range === '7d') {
    return date.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' });
  }
  if (range === '1d') return '';
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

function HistoryInner() {
  const ok = useRequireProfile();
  const { state, locale, tr } = useApp();
  const [range, setRange] = useState<RangeKey>('7d');
  const now = useMemo(() => new Date(), []);

  const summaries = useMemo(
    () => aggregateByDomain(state.attempts, range, now),
    [state.attempts, range, now],
  );
  const composite = compositeScore(summaries);
  const series = useMemo(() => dailySeries(state.attempts, range, now), [state.attempts, range, now]);
  const vectors = useMemo(() => vectorSummary(state.attempts, now), [state.attempts, now]);
  const streak = currentStreak(state.sessions, now);
  const chartData = series.map((point) => ({
    label: dayLabel(point.date, range, locale),
    value: point.score,
  }));
  const hasAny = state.attempts.length > 0;

  if (!ok) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  return (
    <Page>
      <AppHeader backHref="/play" title={tr('historyTitle')} />
      <main data-testid="history">
        <div className="s15-row" style={{ marginBottom: layout.spacing.md }}>
          {RANGE_ORDER.map((key) => {
            const active = range === key;
            return (
              <BigButton
                key={key}
                label={tr(RANGE_LABEL[key])}
                variant={active ? 'primary' : 'secondary'}
                onClick={() => setRange(key)}
                testId={`range-${key}`}
                ariaLabel={tr(RANGE_LABEL[key])}
                style={{ minWidth: 110 }}
              />
            );
          })}
        </div>

        {!hasAny ? (
          <Card testId="history-empty">
            <p style={{ fontSize: 24 }}>{tr('noHistory')}</p>
            <Link href="/play" style={{ fontSize: 22, fontWeight: 700 }}>
              ← {tr('appName')}
            </Link>
          </Card>
        ) : (
          <>
            <Card style={{ marginBottom: layout.spacing.md }}>
              <p style={{ fontSize: 22, color: colors.inkSoft, marginBottom: 4 }}>
                {tr('compositeScore')}
              </p>
              <p
                data-testid="composite-score"
                style={{ fontSize: 56, fontWeight: 800, color: colors.teal, marginBottom: 4 }}
              >
                {composite}
                <span style={{ fontSize: 24, color: colors.inkSoft }}> / 100</span>
              </p>
              <p style={{ fontSize: 20, color: colors.inkSoft, marginBottom: 12 }}>
                🔥 {streak > 0 ? tr('streak', { n: streak }) : tr('streakZero')}
              </p>
              <BarChart data={chartData} ariaLabel={tr('compositeScore')} />
            </Card>

            <Card testId="vectors" style={{ marginBottom: layout.spacing.md }}>
              <h2 style={{ fontSize: 26 }}>{tr('practiceAreas')}</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {vectors.vectors.map((vector) => (
                  <li key={vector.id} data-testid={`vector-${vector.id}`}>
                    <div className="s15-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 22, fontWeight: 700 }}>
                        {vectorLabel(locale, vector.id)}
                      </span>
                      <span style={{ fontSize: 22, color: colors.inkSoft }}>
                        {vector.confidence > 0
                          ? `${vector.score} / 100`
                          : tr('notPractised')}
                      </span>
                    </div>
                    <div className="s15-skill-bar" aria-hidden="true">
                      <div
                        className="s15-skill-fill"
                        style={{ width: `${vector.confidence > 0 ? vector.score : 0}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>

            <Card style={{ marginBottom: layout.spacing.md }}>
              <h2 style={{ fontSize: 26 }}>{tr('perDomain')}</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {summaries.map((summary) => (
                  <li
                    key={summary.domain}
                    data-testid={`domain-${summary.domain}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      borderBottom: `2px solid ${colors.border}`,
                      paddingBottom: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 24, fontWeight: 700 }}>
                        {domainLabel(locale, summary.domain as KnownDomain)}
                      </div>
                      <div style={{ fontSize: 19, color: colors.inkSoft }}>
                        {tr('accuracy')} {Math.round(summary.accuracy * 100)}% · {tr('plays', { n: summary.plays })}{' '}
                        · {tr('level')} {Math.round(summary.level * 10) / 10}
                      </div>
                    </div>
                    <div style={{ fontSize: 30, fontWeight: 800, color: colors.teal }}>
                      {summary.score}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}

        <Link
          href="/caregiver"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: layout.minButtonHeight,
            padding: '12px 22px',
            borderRadius: layout.radius,
            border: `2px solid ${colors.teal}`,
            color: colors.teal,
            background: colors.surface,
            fontSize: 22,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          {tr('viewFamily')}
        </Link>
      </main>
    </Page>
  );
}

export default function HistoryPage() {
  return (
    <AppProvider>
      <HistoryInner />
    </AppProvider>
  );
}
