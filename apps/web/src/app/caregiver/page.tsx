'use client';

import { useMemo, useState } from 'react';
import {
  buildWeeklyReport,
  dailySeries,
  domainScoreOf,
  vectorSummary,
  type AttemptRecord,
  type Domain,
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
} from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page, useRequireProfile } from '@/components/AppHeader';
import { BarChart } from '@/components/BarChart';
import type { Invite } from '@/lib/store';

function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => undefined);
  }
  return Promise.resolve();
}

function dayLabel(dateKey: string, locale: Locale): string {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' });
}

function CaregiverInner() {
  const ok = useRequireProfile();
  const { state, locale, tr, createInvite, seedDemo } = useApp();
  const now = useMemo(() => new Date(), []);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState<'code' | 'summary' | null>(null);

  const report = useMemo(
    () => buildWeeklyReport(state.sessions, state.attempts, now),
    [state.sessions, state.attempts, now],
  );
  const series = useMemo(() => dailySeries(state.attempts, '7d', now), [state.attempts, now]);
  const chartData = series.map((point) => ({ label: dayLabel(point.date, locale), value: point.score }));
  const hasData = state.sessions.length > 0 || state.attempts.length > 0;

  // Skills that improved: this week compared with the week before, in plain points.
  const improved = useMemo(() => {
    const weekAgo = now.getTime() - 7 * 86_400_000;
    const twoWeeksAgo = now.getTime() - 14 * 86_400_000;
    const groups = new Map<Domain, { recent: AttemptRecord[]; before: AttemptRecord[] }>();
    for (const a of state.attempts) {
      const t = Date.parse(a.completedAt);
      if (!Number.isFinite(t) || t > now.getTime() + 60_000 || t < twoWeeksAgo) continue;
      const cur = groups.get(a.domain) ?? { recent: [], before: [] };
      if (t >= weekAgo) cur.recent.push(a);
      else cur.before.push(a);
      groups.set(a.domain, cur);
    }
    const avg = (list: AttemptRecord[]) =>
      domainScoreOf(
        list.reduce((s, a) => s + a.accuracy, 0) / list.length,
        list.reduce((s, a) => s + a.level, 0) / list.length,
      );
    const out: Array<{ domain: Domain; delta: number }> = [];
    for (const [domain, group] of groups) {
      if (group.recent.length === 0 || group.before.length === 0) continue;
      const delta = Math.round(avg(group.recent) - avg(group.before));
      if (delta > 0) out.push({ domain, delta });
    }
    return out.sort((a, b) => b.delta - a.delta);
  }, [state.attempts, now]);

  const focus = useMemo(() => vectorSummary(state.attempts, now).focus, [state.attempts, now]);

  if (!ok) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  const onCopy = (kind: 'code' | 'summary', text: string) => {
    void copyText(text);
    setCopied(kind);
    setTimeout(() => setCopied((current) => (current === kind ? null : current)), 1800);
  };

  return (
    <Page>
      <AppHeader backHref="/play" title={tr('caregiverTitle')} />
      <main data-testid="caregiver">
        <Card style={{ marginBottom: layout.spacing.md }}>
          <p style={{ fontSize: 22, marginBottom: 8 }}>{tr('caregiverIntro')}</p>
          <p style={{ fontSize: 20, color: colors.teal, fontWeight: 700, marginBottom: 0 }}>
            🔒 {tr('readOnlyNote')}
          </p>
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('summaryTitle')}</h2>
          {hasData ? (
            <>
              <div className="s15-grid-2" style={{ marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 20, color: colors.inkSoft }}>{tr('daysUsed')}</div>
                  <div data-testid="days-used" style={{ fontSize: 34, fontWeight: 800, color: colors.teal }}>
                    {report.daysUsed} / 7
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 20, color: colors.inkSoft }}>{tr('sessionsFinished')}</div>
                  <div data-testid="sessions-finished" style={{ fontSize: 34, fontWeight: 800, color: colors.teal }}>
                    {report.sessionsCompleted}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 20, color: colors.inkSoft }}>{tr('averageScore')}</div>
                  <div data-testid="average-score" style={{ fontSize: 34, fontWeight: 800, color: colors.teal }}>
                    {report.composite} / 100
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 22 }}>{report.summary[locale]}</p>
              <h3 style={{ fontSize: 22, marginTop: 12 }}>{tr('weeklyTrend')}</h3>
              <BarChart data={chartData} ariaLabel={tr('weeklyTrend')} />
              <h3 style={{ fontSize: 22, marginTop: 12 }}>{tr('skills')}</h3>
              <ul style={{ marginBottom: 12 }}>
                {report.domains.map((d) => (
                  <li key={d.domain} style={{ fontSize: 22 }}>
                    {domainLabel(locale, d.domain as KnownDomain)} — {d.score} / 100
                  </li>
                ))}
              </ul>
              <BigButton
                label={copied === 'summary' ? tr('copied') : tr('copySummary')}
                variant="secondary"
                onClick={() => onCopy('summary', report.shareText)}
                testId="copy-summary"
                fullWidth
              />
            </>
          ) : (
            <>
              <p style={{ fontSize: 22 }}>{tr('noHistory')}</p>
              <BigButton
                label={tr('loadSample')}
                variant="secondary"
                onClick={() => void seedDemo()}
                testId="load-sample"
              />
            </>
          )}
        </Card>

        {hasData ? (
          <Card testId="family-next" style={{ marginBottom: layout.spacing.md }}>
            <h2 style={{ fontSize: 26 }}>{tr('habitTitle')}</h2>
            <p data-testid="habit-line" style={{ fontSize: 22 }}>
              {report.daysUsed >= 4
                ? `🌼 ${tr('habitGood', { n: report.daysUsed })}`
                : `🌱 ${tr('habitLow', { n: report.daysUsed })}`}
            </p>
            <h2 style={{ fontSize: 26 }}>{tr('improvedTitle')}</h2>
            {improved.length > 0 ? (
              <ul style={{ marginBottom: 8 }}>
                {improved.map((item) => (
                  <li key={item.domain} style={{ fontSize: 22 }}>
                    📈 {tr('improvedLine', {
                      skill: domainLabel(locale, item.domain as KnownDomain),
                      n: item.delta,
                    })}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ fontSize: 22 }}>{tr('noImproved')}</p>
            )}
            <h2 style={{ fontSize: 26 }}>{tr('nextStepTitle')}</h2>
            <p data-testid="next-step" style={{ fontSize: 22, marginBottom: 0 }}>
              🌱{' '}
              {focus
                ? tr('nextStepBody', { skill: vectorLabel(locale, focus) })
                : tr('nextStepStart')}
            </p>
          </Card>
        ) : null}

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('inviteCreate')}</h2>
          <BigButton
            label={tr('inviteCreate')}
            onClick={() => setInvite(createInvite())}
            testId="create-invite"
          />
          {invite ? (
            <div
              data-testid="invite-card"
              style={{
                marginTop: 12,
                background: colors.tealSoft,
                border: `${layout.borderWidth}px solid ${colors.teal}`,
                borderRadius: layout.radius,
                padding: layout.spacing.md,
              }}
            >
              <div style={{ fontSize: 20, color: colors.inkSoft }}>{tr('inviteCode')}</div>
              <div
                data-testid="invite-code"
                style={{ fontSize: 42, fontWeight: 800, letterSpacing: 6, color: colors.teal }}
              >
                {invite.code}
              </div>
              <p style={{ fontSize: 20 }}>{tr('inviteHint')}</p>
              <BigButton
                label={copied === 'code' ? tr('copied') : tr('copyCode')}
                variant="secondary"
                onClick={() => onCopy('code', invite.code)}
                testId="copy-code"
              />
            </div>
          ) : null}
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('linkedTitle')}</h2>
          {state.invites.length === 0 ? (
            <p style={{ fontSize: 22, marginBottom: 0 }}>{tr('noLinked')}</p>
          ) : (
            <ul>
              {state.invites.map((item) => (
                <li key={item.code} style={{ fontSize: 22 }}>
                  {item.code} · {new Date(item.createdAt).toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN')}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <p className="s15-muted" style={{ fontSize: 18 }}>
          {tr('demoNote')}
        </p>
      </main>
    </Page>
  );
}

export default function CaregiverPage() {
  return (
    <AppProvider>
      <CaregiverInner />
    </AppProvider>
  );
}
