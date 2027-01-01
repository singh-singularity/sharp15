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
  const todayKey = localDateKey(now);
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
        style={{
          marginBottom: layout.spacing.md,
          background: 'linear-gradient(135deg, #fffdf8 0%, #eaf6f2 100%)',
          borderColor: colors.teal,
        }}
      >
        <SpokenText
          as="h1"
          size="xl"
          text={greeting}
          onSpeak={(text) => speak(text)}
          speakLabel={tr('readAloud')}
        />
        <p style={{ fontSize: 24, color: colors.inkSoft, marginTop: 4 }}>{tr('homeSubtitle')}</p>
        <div className="s15-row" style={{ marginTop: 12 }}>
          <span className="s15-chip" data-testid="streak">
            🔥 {streak.days > 0 ? tr('streak', { n: streak.days }) : tr('streakZero')}
          </span>
          {best > 0 ? (
            <span className="s15-chip" data-testid="best-streak">
              🏆 {tr('bestStreak', { n: best })}
            </span>
          ) : null}
          {streak.days > 0 && streak.restDaysUsed > 0 ? (
            <span className="s15-chip" data-testid="rest-day">
              🛟 {tr('restDayUsed')}
            </span>
          ) : null}
          {milestone ? (
            <span className="s15-chip" data-testid="streak-milestone">
              🎉 {tr('milestoneDays', { n: milestone })}
            </span>
          ) : null}
          <span className="s15-chip" data-testid="daily-goal">
            {doneToday ? `✓ ${tr('dailyGoalDone')}` : `🎯 ${tr('dailyGoal')}`}
          </span>
          {state.points > 0 ? (
            <span className="s15-chip" data-testid="total-points">
              ⚡ {tr('pointsTotal', { n: state.points })}
            </span>
          ) : null}
          <span className="s15-chip">🗓️ {rhythmLabel}</span>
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
