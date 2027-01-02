'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import {
  BigButton,
  Card,
  SpokenText,
  anchorLabel,
  colors,
  domainLabel,
  isKnownAnchor,
  layout,
  vectorLabel,
  type KnownDomain,
  type StringKey,
} from '@sharp15/ui/web';
import {
  DAILY_MIX_DOMAINS,
  bestStreak,
  buildFocusPlan,
  dailyQuests,
  daysAway,
  domainScoreOf,
  getGame,
  localDateKey,
  mostImprovedDomain,
  nextStreakMilestone,
  rhythmInfo,
  streakMilestone,
  streakState,
  vectorSummary,
  type QuestId,
} from '@sharp15/core';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page } from '@/components/AppHeader';
import { Onboarding } from '@/components/Onboarding';
import { Flame } from '@/components/Flame';
import { makeDailyPlan } from '@/lib/plan';

const QUEST_KEYS: Record<QuestId, StringKey> = {
  warmStart: 'quest_warmStart',
  bodyMove: 'quest_bodyMove',
  dailySession: 'quest_dailySession',
};

const LINKS = [
  { href: '/history', key: 'history', icon: '📈' },
  { href: '/hearing', key: 'hearingCheck', icon: '👂' },
  { href: '/caregiver', key: 'familyView', icon: '👪' },
  { href: '/settings', key: 'settings', icon: '⚙️' },
  { href: '/privacy', key: 'privacyLink', icon: '🔒' },
] as const;

function HomeInner() {
  const router = useRouter();
  const { ready, state, locale, tr, speak } = useApp();
  const now = useMemo(() => new Date(), []);
  const plan = useMemo(() => makeDailyPlan(state, now), [state, now]);
  const todayKey = localDateKey(now);
  const weekDays = useMemo(() => {
    const done = new Set(
      state.sessions
        .filter((s) => s.completedAt)
        .map((s) => localDateKey(new Date(s.completedAt as string))),
    );
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(today);
      day.setDate(today.getDate() - (6 - i));
      const key = localDateKey(day);
      const isToday = key === todayKey;
      return {
        key,
        isToday,
        stateName: done.has(key) ? 'done' : isToday ? 'today' : 'missed',
        label: day.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' }),
      };
    });
  }, [state.sessions, now, todayKey, locale]);

  if (!ready) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  if (!state.profile?.onboarded) {
    return (
      <Page>
        <Onboarding />
      </Page>
    );
  }

  const profile = state.profile;
  const streak = streakState(state.sessions, now);
  const best = bestStreak(state.sessions);
  const improved = mostImprovedDomain(state.attempts, now);
  const rhythm = rhythmInfo(profile.createdAt, now);
  const milestone = streak.days > 0 ? streakMilestone(streak.days) : null;
  const nextMilestone = nextStreakMilestone(streak.days);
  const quests = dailyQuests(state.attempts, state.sessions, now);
  const away = daysAway(state.sessions, now);
  const focus = vectorSummary(state.attempts, now).focus;
  const focusPlan = buildFocusPlan(state.attempts, now);
  const todayAttempts = state.attempts.filter((a) => localDateKey(new Date(a.completedAt)) === todayKey);
  const doneToday = state.sessions.some(
    (s) => s.completedAt && localDateKey(new Date(s.completedAt)) === todayKey,
  );
  const todayScore =
    todayAttempts.length > 0
      ? Math.round(
          todayAttempts.reduce((sum, a) => sum + domainScoreOf(a.accuracy, a.level), 0) /
            todayAttempts.length,
        )
      : 0;
  const gameSteps = plan.steps.filter((s) => s.kind === 'game');
  const stepGame = gameSteps[0] ? getGame(gameSteps[0].gameId) : null;
  const isLevelCheck = stepGame?.id === 'level-check';
  const greeting = tr('hello', { name: profile.name });
  const anchorCue = isKnownAnchor(profile.routineAnchor)
    ? anchorLabel(locale, profile.routineAnchor)
    : profile.routineAnchor === 'custom'
      ? profile.routineAnchorText?.trim() || null
      : null;
  const rhythmLabel =
    rhythm.phase === 'foundation'
      ? tr('rhythmFoundation', { week: Math.min(4, rhythm.week) })
      : rhythm.phase === 'booster'
        ? tr('rhythmBooster')
        : tr('rhythmMaintenance');

  return (
    <Page>
      <AppHeader title={tr('appName')} />

      <Card
        className="gj-hero"
        style={{
          marginBottom: layout.spacing.md,
          background:
            'radial-gradient(420px 260px at 100% -10%, rgba(255,196,92,0.3) 0%, transparent 70%), linear-gradient(135deg, #052f2f 0%, #0a5a55 52%, #159180 100%)',
          borderColor: 'transparent',
        }}
      >
        <div className="gj-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
            <SpokenText
              as="h1"
              size="xl"
              text={greeting}
              onSpeak={(text) => speak(text)}
              speakLabel={tr('readAloud')}
              color="#ffffff"
            />
            <p style={{ fontSize: 22, color: 'rgba(255,255,255,0.9)', marginTop: 2, marginBottom: 6 }}>
              {tr('homeSubtitle')}
            </p>
            <p style={{ fontSize: 20, fontWeight: 700, color: '#ffe3a3', marginBottom: 0 }}>
              {doneToday || streak.days > 0 ? `🔥 ${tr('flameKeep')}` : `🌼 ${tr('flameStart')}`}
            </p>
          </div>
          <div
            className="gj-flame-badge"
            data-testid="streak"
            aria-label={streak.days > 0 ? tr('streak', { n: streak.days }) : tr('streakZero')}
          >
            <Flame size={52} lit={streak.days > 0 || doneToday} />
            <div>
              <div className="gj-flame-num">{streak.days}</div>
              <div className="gj-flame-lbl">{tr('daysLabel')} 🔥</div>
            </div>
          </div>
        </div>
        <div className="gj-week" data-testid="week-strip" aria-label={tr('weekTitle')}>
          {weekDays.map((day) => (
            <div
              key={day.key}
              className="gj-day"
              data-state={day.stateName}
              aria-label={`${day.label}: ${day.isToday ? tr('weekToday') : day.stateName === 'done' ? tr('weekDone') : tr('weekMissed')}`}
            >
              <span className="gj-day-dot" aria-hidden="true">
                {day.stateName === 'done' ? '✓' : day.isToday ? '🔥' : '·'}
              </span>
              {day.label}
            </div>
          ))}
        </div>
        <div className="s15-row" style={{ marginTop: 16, position: 'relative' }}>
          <span className="s15-chip gj-chip-dark" data-testid="daily-goal">
            {doneToday ? `✓ ${tr('dailyGoalDone')}` : `🎯 ${tr('dailyGoal')}`}
          </span>
          {state.points > 0 ? (
            <span className="s15-chip gj-chip-dark" data-testid="total-points">
              ⚡ {tr('pointsTotal', { n: state.points })}
            </span>
          ) : null}
          {best > 0 ? (
            <span className="s15-chip gj-chip-dark" data-testid="best-streak">
              🏆 {tr('bestStreak', { n: best })}
            </span>
          ) : null}
          {streak.days > 0 && streak.restDaysUsed > 0 ? (
            <span className="s15-chip gj-chip-dark" data-testid="rest-day">
              🛟 {tr('restDayUsed')}
            </span>
          ) : null}
          {milestone ? (
            <span className="s15-chip gj-chip-dark" data-testid="streak-milestone">
              🎉 {tr('milestoneDays', { n: milestone })}
            </span>
          ) : null}
          <span className="s15-chip gj-chip-dark">🗓️ {rhythmLabel}</span>
        </div>
      </Card>

      {away !== null && away >= 3 && !doneToday ? (
        <Card
          testId="welcome-back"
          style={{ marginBottom: layout.spacing.md, background: colors.tealSoft, borderColor: colors.teal }}
        >
          <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 0 }}>
            👋 {tr('welcomeBack', { name: profile.name })}
          </p>
        </Card>
      ) : null}

      {improved ? (
        <Card
          testId="improved-card"
          style={{
            marginBottom: layout.spacing.md,
            background: colors.tealSoft,
            borderColor: colors.teal,
          }}
        >
          <p style={{ fontSize: 24, marginBottom: 0, fontWeight: 700 }}>
            <span data-testid="improved-text">
              📈 {tr('improvedMost', { skill: domainLabel(locale, improved.domain as KnownDomain) })}
            </span>{' '}
            <span style={{ color: colors.success }}>{tr('improvedBy', { n: improved.delta })}</span>
          </p>
        </Card>
      ) : null}

      {doneToday ? (
        <Card style={{ marginBottom: layout.spacing.md, background: colors.tealSoft, borderColor: colors.teal }}>
          <p style={{ fontSize: 26, fontWeight: 700, marginBottom: 4 }}>{tr('sessionDoneToday')}</p>
          <p style={{ marginBottom: 4 }}>
            {tr('todayScore')}: <strong data-testid="today-score">{todayScore}</strong> / 100
          </p>
          <p data-testid="tomorrow-plan" style={{ marginBottom: 0, fontWeight: 700 }}>
            ☀️{' '}
            {focus
              ? tr('focusTomorrow', { focus: vectorLabel(locale, focus) })
              : tr('comeBackTomorrow')}
          </p>
          <p data-testid="come-back-tomorrow" className="s15-muted" style={{ marginBottom: 0 }}>
            {streak.days > 0 ? tr('keepTomorrow', { n: streak.days }) : tr('comeBackTomorrow')}
            {nextMilestone
              ? ` ${tr('milestoneToGo', { n: nextMilestone.toGo, m: nextMilestone.days })}`
              : ''}
          </p>
        </Card>
      ) : null}

      {!doneToday && streak.days > 0 ? (
        <Card
          testId="keep-streak"
          style={{ marginBottom: layout.spacing.md, background: '#fff7e6', borderColor: '#f4c95d' }}
        >
          <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>
            🔥 {tr('keepStreak', { n: streak.days })}
          </p>
          {nextMilestone ? (
            <p data-testid="next-milestone" style={{ marginBottom: 4 }}>
              🎯 {tr('milestoneToGo', { n: nextMilestone.toGo, m: nextMilestone.days })}
            </p>
          ) : null}
          {streak.restDaysLeft > 0 ? (
            <p className="s15-muted" style={{ marginBottom: 0 }}>
              🛟 {tr('streakSafeTomorrow')}
            </p>
          ) : null}
        </Card>
      ) : null}

      <div style={{ marginBottom: layout.spacing.md }}>
        {anchorCue ? (
          <p
            data-testid="habit-cue"
            style={{
              textAlign: 'center',
              fontSize: 22,
              fontWeight: 700,
              color: colors.teal,
              marginBottom: layout.spacing.sm,
            }}
          >
            🌼 {tr('anchorCue', { anchor: anchorCue })}
          </p>
        ) : null}
        <BigButton
          label={doneToday ? tr('playAgain') : tr('startSession')}
          onClick={() => {
            speak(tr('startSession'));
            router.push('/play/session');
          }}
          fullWidth
          testId="start-session"
          style={{ fontSize: 28, minHeight: 84 }}
          icon={<span aria-hidden="true">▶</span>}
        />
        <p className="s15-muted" style={{ marginTop: 8, textAlign: 'center' }}>
          {tr('startHint')}
        </p>
      </div>

      <Card testId="quests" style={{ marginBottom: layout.spacing.md }}>
        <h2 style={{ fontSize: 24 }}>{tr('questsTitle')}</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {quests.map((quest) => (
            <li
              key={quest.id}
              data-testid={`quest-${quest.id}`}
              data-done={quest.done ? 'true' : 'false'}
              style={{
                fontSize: 22,
                fontWeight: quest.done ? 700 : 400,
                color: quest.done ? colors.success : colors.ink,
              }}
            >
              {quest.done ? '✓' : '○'} {tr(QUEST_KEYS[quest.id])}
            </li>
          ))}
        </ul>
        <p className="s15-muted" style={{ fontSize: 19, marginTop: 10, marginBottom: 0 }}>
          🛟 {tr('restDayNote')}
        </p>
      </Card>

      <Card style={{ marginBottom: layout.spacing.md }}>
        <h2 style={{ fontSize: 24 }}>{tr('todaysDomains')}</h2>
        <div className="s15-row">
          {gameSteps.map((step) => (
            <span key={step.gameId} className="s15-chip" data-testid={`todays-${step.gameId}`}>
              {getGame(step.gameId).title[locale]}
            </span>
          ))}
        </div>
        {focus ? (
          <p data-testid="today-focus" style={{ marginTop: 10, marginBottom: 6, fontWeight: 700 }}>
            🌱 {tr('focusToday', { focus: vectorLabel(locale, focus) })}
          </p>
        ) : null}
        <p style={{ marginTop: focus ? 0 : 10, marginBottom: 6 }}>
          {isLevelCheck ? tr('levelCheckAbout') : tr('dailyMixAbout')}
        </p>
        <p className="s15-muted" style={{ marginBottom: 0 }}>
          {DAILY_MIX_DOMAINS.map((domain) => domainLabel(locale, domain as KnownDomain)).join(' · ')}
        </p>
      </Card>

      <Card testId="focus-plan" style={{ marginBottom: layout.spacing.md }}>
        <h2 style={{ fontSize: 24 }}>🎯 {tr('focusPlanTitle')}</h2>
        <p className="s15-muted" style={{ fontSize: 20, marginBottom: 10 }}>
          {tr('focusPlanHint')}
        </p>
        <ol
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {focusPlan.focus.map((item, index) => (
            <li key={item.id} data-testid={`focus-item-${index}`} style={{ fontSize: 22 }}>
              <div className="s15-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontWeight: 700 }}>{index + 1}. {item.title[locale]}</span>
                <span className="s15-chip">{domainLabel(locale, item.domain as KnownDomain)}</span>
              </div>
              <p className="s15-muted" style={{ fontSize: 19, margin: '4px 0 0' }}>
                {item.reason[locale]}
              </p>
            </li>
          ))}
        </ol>
        <h2 style={{ fontSize: 24, marginTop: 18 }}>🗓️ {tr('weekPlanTitle')}</h2>
        <p className="s15-muted" style={{ fontSize: 20, marginBottom: 10 }}>
          {tr('weekPlanHint')}
        </p>
        <ul
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {focusPlan.days.map((day) => {
            const date = new Date(now);
            date.setDate(now.getDate() + day.dayOffset);
            const label =
              day.dayOffset === 0
                ? tr('planToday')
                : day.dayOffset === 1
                  ? tr('planTomorrow')
                  : date.toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' });
            return (
              <li
                key={day.dayOffset}
                data-testid={`plan-day-${day.dayOffset}`}
                style={{
                  border: `1px solid ${colors.border}`,
                  borderRadius: layout.radius,
                  padding: '10px 14px',
                  fontSize: 20,
                }}
              >
                <div className="s15-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                  <strong>{label}</strong>
                  <span className="s15-muted">{tr('planMinutes', { n: day.minutes })}</span>
                </div>
                <div>{day.focusTitles.map((title) => title[locale]).join(' · ')}</div>
              </li>
            );
          })}
        </ul>
      </Card>

      <nav aria-label="More" className="s15-grid-2">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              minHeight: layout.minButtonHeight,
              padding: '14px 18px',
              borderRadius: layout.radius,
              border: `2px solid ${colors.border}`,
              background: colors.surface,
              color: colors.teal,
              fontSize: 22,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <span aria-hidden="true" style={{ fontSize: 26 }}>
              {link.icon}
            </span>
            {tr(link.key)}
          </Link>
        ))}
      </nav>
    </Page>
  );
}

export default function PlayPage() {
  return (
    <AppProvider>
      <HomeInner />
    </AppProvider>
  );
}
