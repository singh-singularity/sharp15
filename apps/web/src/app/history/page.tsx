'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  aggregateByDomain,
  compositeScore,
  currentStreak,
  dailySeries,
  localDateKey,
  rangeStart,
  vectorSummary,
  type AttemptRecord,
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

interface ProgressRow {
  dateKey: string;
  games: number;
  rightPct: number;
  points: number;
}

function formatDay(dateKey: string, locale: Locale): string {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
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

  // Readable day-by-day table, newest day first, for the selected range.
  const progressRows = useMemo<ProgressRow[]>(() => {
    const start = rangeStart(range, now);
    const days = new Map<string, { attempts: AttemptRecord[]; points: number }>();
    const dayOf = (iso: string): string | null => {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return null;
      if (start && date < start) return null;
      return localDateKey(date);
    };
    for (const attempt of state.attempts) {
      const key = dayOf(attempt.completedAt);
      if (!key) continue;
      const day = days.get(key) ?? { attempts: [], points: 0 };
      day.attempts.push(attempt);
      days.set(key, day);
    }
    for (const session of state.sessions) {
      if (!session.completedAt) continue;
      const key = dayOf(session.completedAt);
      if (!key) continue;
      const day = days.get(key) ?? { attempts: [], points: 0 };
      day.points += session.points ?? 0;
      days.set(key, day);
    }
    return [...days.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, day]) => ({
        dateKey,
        games: day.attempts.length,
        rightPct:
          day.attempts.length > 0
            ? Math.round(
                (day.attempts.reduce((sum, a) => sum + Math.max(0, Math.min(1, a.accuracy)), 0) /
                  day.attempts.length) *
                  100,
              )
            : 0,
        points: day.points,
      }));
  }, [state.attempts, state.sessions, range, now]);

  const downloadTable = () => {
    const header = [tr('colDay'), tr('colGames'), tr('colRight'), tr('colPoints')];
    const lines = progressRows.map((row) => [
      row.dateKey,
      String(row.games),
      `${row.rightPct}%`,
      String(row.points),
    ]);
    const csv = [header, ...lines]
      .map((cells) => cells.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sharp15-progress-${localDateKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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

            <Card testId="progress-table-card" style={{ marginBottom: layout.spacing.md }}>
              <h2 style={{ fontSize: 26 }}>{tr('progressTable')}</h2>
              {progressRows.length === 0 ? (
                <p className="s15-muted" style={{ marginBottom: 0 }}>
                  {tr('noHistory')}
                </p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table
                    data-testid="progress-table"
                    style={{ width: '100%', borderCollapse: 'collapse', fontSize: 22 }}
                  >
                    <thead>
                      <tr>
                        {(['colDay', 'colGames', 'colRight', 'colPoints'] as const).map((key) => (
                          <th
                            key={key}
                            scope="col"
                            style={{
                              textAlign: key === 'colDay' ? 'left' : 'right',
                              padding: '8px 6px',
                              borderBottom: `2px solid ${colors.border}`,
                              color: colors.inkSoft,
                              fontWeight: 700,
                              fontSize: 20,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {tr(key)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {progressRows.map((row) => (
                        <tr key={row.dateKey} data-testid={`progress-row-${row.dateKey}`}>
                          <td style={{ padding: '10px 6px', borderBottom: `2px solid ${colors.border}` }}>
                            {formatDay(row.dateKey, locale)}
                          </td>
                          <td style={{ padding: '10px 6px', borderBottom: `2px solid ${colors.border}`, textAlign: 'right' }}>
                            {row.games}
                          </td>
                          <td style={{ padding: '10px 6px', borderBottom: `2px solid ${colors.border}`, textAlign: 'right' }}>
                            {row.games > 0 ? `${row.rightPct}%` : '—'}
                          </td>
                          <td
                            style={{
                              padding: '10px 6px',
                              borderBottom: `2px solid ${colors.border}`,
                              textAlign: 'right',
                              fontWeight: 700,
                              color: colors.teal,
                            }}
                          >
                            ⚡ {row.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div style={{ marginTop: 14 }}>
                <BigButton
                  label={tr('downloadTable')}
                  variant="secondary"
                  onClick={downloadTable}
                  testId="download-table"
                  disabled={progressRows.length === 0}
                />
              </div>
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
