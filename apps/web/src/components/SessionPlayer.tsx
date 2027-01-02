'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BANK_TYPES,
  SAFETY_CARD,
  domainScoreOf,
  getGame,
  makeDailyMix,
  streakState,
  vectorSummary,
  type AttemptRecord,
  type Domain,
  type GameEvent,
  type Result,
  type SessionPlan,
  type SessionRecord,
  type SessionStep,
} from '@sharp15/core';
import {
  BigButton,
  Card,
  ProgressRing,
  SpokenText,
  colors,
  domainLabel,
  layout,
  vectorLabel,
  type KnownDomain,
} from '@sharp15/ui/web';
import { useApp } from '@/components/AppContext';
import { Page } from '@/components/AppHeader';
import { Flame } from '@/components/Flame';
import { PlayStep } from '@/games/PlayStep';
import { makeDailyPlan, startLevelsFor } from '@/lib/plan';
import { uid } from '@/lib/store';

function stepKey(step: SessionStep, index: number): string {
  return `${index}-${step.kind}-${step.gameId}`;
}

export function SessionPlayer() {
  const router = useRouter();
  const {
    ready,
    state,
    locale,
    tr,
    speak,
    stopSpeaking,
    addAttempts,
    addPoints,
    saveSession,
  } = useApp();

  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [phase, setPhase] = useState<'intro' | 'play'>('intro');
  const [localAttempts, setLocalAttempts] = useState<AttemptRecord[]>([]);
  const [sessionPoints, setSessionPoints] = useState(0);
  const planRef = useRef<SessionPlan | null>(null);
  const sessionRef = useRef<SessionRecord | null>(null);
  const spokenKeyRef = useRef('');
  const redirectedRef = useRef(false);

  // Build the plan once, after saved state has loaded.
  useEffect(() => {
    if (!ready || planRef.current || redirectedRef.current) return;
    if (!state.profile?.onboarded) {
      redirectedRef.current = true;
      router.replace('/play');
      return;
    }
    const nextPlan = makeDailyPlan(state, new Date());
    const record: SessionRecord = {
      id: nextPlan.id,
      startedAt: new Date().toISOString(),
      completedAt: null,
      plan: nextPlan,
      attemptIds: [],
    };
    planRef.current = nextPlan;
    sessionRef.current = record;
    saveSession(record);
    setPlan(nextPlan);
  }, [ready, state, router, saveSession]);

  const step: SessionStep | null = plan ? plan.steps[stepIndex] ?? null : null;

  const game = useMemo(() => {
    if (!step || step.kind === 'recap') return null;
    if (step.gameId === 'daily-mix' && step.variant !== undefined) {
      return makeDailyMix(step.variant, step.picks);
    }
    return getGame(step.gameId);
  }, [step]);

  const todayScore = useMemo(() => {
    if (localAttempts.length === 0) return 0;
    const sum = localAttempts.reduce((acc, a) => acc + domainScoreOf(a.accuracy, a.level), 0);
    return Math.round(sum / localAttempts.length);
  }, [localAttempts]);

  const name = state.profile?.name || '';
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle');
  const sortedAttempts = useMemo(
    () => [...localAttempts].sort((a, b) => b.accuracy - a.accuracy || b.level - a.level),
    [localAttempts],
  );
  const bestAttempt = sortedAttempts[0];
  const nextFocus = useMemo(
    () => vectorSummary([...state.attempts, ...localAttempts], new Date()).focus,
    [state.attempts, localAttempts],
  );
  const recapStreak = useMemo(() => streakState(state.sessions, new Date()), [state.sessions]);
  // First-test result: one level per question type, shown after the test.
  const firstTestLevels = useMemo(() => {
    const found = localAttempts.find((a) => a.gameId === 'level-check');
    const levels = found?.extra?.typeLevels;
    return levels && typeof levels === 'object' ? (levels as Record<string, number>) : null;
  }, [localAttempts]);

  const shareResult = useCallback(() => {
    const line = tr('shareLine', {
      name: name || tr('appName'),
      score: todayScore,
      skill: bestAttempt ? domainLabel(locale, bestAttempt.domain as KnownDomain) : '',
    });
    const fallbackCopy = () => {
      const area = document.createElement('textarea');
      area.value = line;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } catch {
        // The line is still shown on screen for the player to read out.
      }
      area.remove();
      setShareState('copied');
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(line).then(
        () => setShareState('copied'),
        fallbackCopy,
      );
    } else {
      fallbackCopy();
    }
  }, [bestAttempt, locale, name, todayScore, tr]);

  // Explain each step aloud when its intro appears (once per step).
  useEffect(() => {
    if (!plan || !step || phase !== 'intro') return;
    const key = `${plan.id}-${stepIndex}`;
    if (spokenKeyRef.current === key) return;
    spokenKeyRef.current = key;
    if (step.kind === 'recap') {
      speak(
        `${tr('recapTitle')}. ${tr('niceWork', { name })} ${tr('todayScore')} ${todayScore}.`,
      );
      return;
    }
    const game = getGame(step.gameId);
    speak(
      `${SAFETY_CARD.title[locale]}. ${SAFETY_CARD.body[locale]} ${game.title[locale]}. ${game.instructions[locale]}`,
    );
  }, [plan, step, stepIndex, phase, locale, speak, name, todayScore, tr]);

  const handleAttempt = useCallback(
    (result: Result, _events: GameEvent[]) => {
      const p = planRef.current;
      const s = sessionRef.current;
      if (!p || !s) return;
      const current = p.steps[stepIndex];
      if (!current) return;
      const completedAt = new Date().toISOString();
      const typeLevels = result.extra?.typeLevels as Record<string, number> | undefined;
      const isFirstTest = current.gameId === 'level-check';
      const makeRecord = (
        domain: Domain,
        accuracy: number,
        reactionMs: number,
        level: number,
        tests?: Record<string, unknown>,
      ): AttemptRecord => ({
        id: uid('a'),
        kind: 'game',
        gameId: current.gameId,
        domain,
        level,
        accuracy: Math.round(accuracy * 1000) / 1000,
        reactionMs,
        durationS: result.durationS,
        completedAt,
        extra: {
          sessionId: p.id,
          step: current.kind,
          mixed: true,
          ...(tests && Object.keys(tests).length > 0 ? { tests } : {}),
          ...(isFirstTest && typeLevels ? { typeLevels } : {}),
        },
      });
      const byDomain = result.extra?.byDomain as
        | Record<
            string,
            {
              accuracy?: number;
              reactionMs?: number;
              level?: number;
              tests?: Record<string, { accuracy: number; level: number; trials: number }>;
            }
          >
        | undefined;
      // The Daily Mix saves one attempt per skill area, each with that area's level
      // and per-game test detail for the vector scores and next-day recommender.
      const records: AttemptRecord[] =
        byDomain && Object.keys(byDomain).length > 0
          ? Object.entries(byDomain).map(([domain, stats]) =>
              makeRecord(
                domain as Domain,
                stats.accuracy ?? 0,
                stats.reactionMs ?? 0,
                stats.level ?? result.level,
                stats.tests as unknown as Record<string, unknown> | undefined,
              ),
            )
          : [
              makeRecord(
                getGame(current.gameId).domain,
                result.accuracy,
                result.reactionMs,
                result.level,
              ),
            ];
      addAttempts(records);
      const nextIndex = stepIndex + 1;
      const nextStep = p.steps[nextIndex];
      const completed = !nextStep || nextStep.kind === 'recap';
      const nextSession: SessionRecord = {
        ...s,
        attemptIds: [...s.attemptIds, ...records.map((record) => record.id)],
        completedAt: completed ? completedAt : null,
      };
      sessionRef.current = nextSession;
      saveSession(nextSession);
      setLocalAttempts((prev) => [...prev, ...records]);
      setStepIndex(nextIndex);
      setPhase('intro');
    },
    [addAttempts, saveSession, stepIndex],
  );

  const handlePoints = useCallback(
    (points: number) => {
      if (points <= 0) return;
      setSessionPoints((prev) => prev + points);
      addPoints(points);
      const s = sessionRef.current;
      if (s) {
        const nextSession: SessionRecord = { ...s, points: (s.points ?? 0) + points };
        sessionRef.current = nextSession;
        saveSession(nextSession);
      }
    },
    [addPoints, saveSession],
  );

  const stopEarly = useCallback(() => {
    stopSpeaking();
    const s = sessionRef.current;
    if (s && !s.completedAt) saveSession(s);
    router.push('/play');
  }, [router, saveSession, stopSpeaking]);

  if (!ready || !plan || !step) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  const isRecap = step.kind === 'recap';
  const startLevels = game ? startLevelsFor(game.id, state.attempts, new Date()) : {};

  return (
    <Page>
      <main data-testid="session">
        <div
          className="s15-row"
          style={{ justifyContent: 'space-between', marginBottom: layout.spacing.md }}
        >
          <div className="s15-row">
            <span className="s15-chip" data-testid="session-step">
              {isRecap ? tr('recap') : tr('game')}
            </span>
            {sessionPoints > 0 ? (
              <span className="s15-chip" data-testid="session-points">
                ⚡ {tr('sessionPoints', { n: sessionPoints })}
              </span>
            ) : null}
          </div>
          {!isRecap ? (
            <BigButton
              label={tr('exit')}
              variant="ghost"
              onClick={stopEarly}
              testId="session-exit"
              style={{ fontSize: 20 }}
            />
          ) : null}
        </div>

        {isRecap ? (
          <div data-testid="recap">
            <Card
              className="s15-hero"
              style={{
                marginBottom: layout.spacing.md,
                background: 'linear-gradient(135deg, #07403f 0%, #0b5754 55%, #117268 100%)',
                borderColor: 'transparent',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <Flame size={44} lit={recapStreak.days > 0} />
                <h1 style={{ fontSize: 34, color: '#ffffff', margin: 0 }}>{tr('recapTitle')}</h1>
              </div>
              <p style={{ fontSize: 24, color: '#ffffff' }}>{tr('niceWork', { name })}</p>
              <div
                className="s15-row"
                style={{ justifyContent: 'space-between', gap: 16 }}
              >
                <div style={{ color: '#ffffff' }}>
                  <div style={{ fontSize: 22 }}>{tr('todayScore')}</div>
                  <div style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.1 }}>
                    <span data-testid="recap-score">{todayScore}</span>
                    <span style={{ fontSize: 26 }}> / 100</span>
                  </div>
                </div>
                <ProgressRing
                  value={todayScore / 100}
                  size={104}
                  stroke={10}
                  color="#f4c95d"
                  trackColor="rgba(255, 255, 255, 0.25)"
                  label={<span style={{ color: '#ffffff', fontSize: 22 }}>★</span>}
                  ariaLabel={`${todayScore} / 100`}
                />
              </div>
              <div className="s15-row" style={{ marginTop: 12 }}>
                <span
                  className="s15-chip"
                  style={{ background: 'rgba(255, 255, 255, 0.18)', color: '#ffffff' }}
                >
                  ✓ {tr('dailyGoalDone')}
                </span>
                {sessionPoints > 0 ? (
                  <span
                    data-testid="recap-points"
                    className="s15-chip"
                    style={{ background: 'rgba(255, 255, 255, 0.18)', color: '#ffffff' }}
                  >
                    ⚡ {tr('sessionPoints', { n: sessionPoints })}
                  </span>
                ) : null}
                {nextFocus ? (
                  <span
                    data-testid="next-focus"
                    className="s15-chip"
                    style={{ background: 'rgba(255, 255, 255, 0.18)', color: '#ffffff' }}
                  >
                    🌱 {tr('focusTomorrow', { focus: vectorLabel(locale, nextFocus) })}
                  </span>
                ) : null}
                {recapStreak.days > 0 ? (
                  <span
                    data-testid="come-back-tomorrow"
                    className="s15-chip"
                    style={{ background: 'rgba(255, 255, 255, 0.18)', color: '#ffffff' }}
                  >
                    🔥 {tr('keepTomorrow', { n: recapStreak.days })}
                  </span>
                ) : null}
              </div>
            </Card>
            {firstTestLevels ? (
              <Card testId="first-levels" style={{ marginBottom: layout.spacing.md }}>
                <h2 style={{ fontSize: 26 }}>🌟 {tr('firstLevelsTitle')}</h2>
                <p style={{ fontSize: 21 }}>{tr('firstLevelsBody')}</p>
                <ul
                  style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: 12,
                  }}
                >
                  {BANK_TYPES.map((type) => {
                    const level = firstTestLevels[type.id];
                    if (typeof level !== 'number') return null;
                    const pct = Math.round((level / 10) * 100);
                    return (
                      <li key={type.id} data-testid={`first-level-${type.id}`} style={{ fontSize: 22 }}>
                        <div className="s15-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontWeight: 700 }}>{type.title[locale]}</span>
                          <span style={{ color: colors.teal, fontWeight: 800 }}>
                            {tr('level')} {level} / 10
                          </span>
                        </div>
                        <div className="s15-skill-bar" aria-hidden="true">
                          <div className="s15-skill-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ) : null}
            <Card style={{ marginBottom: layout.spacing.md }}>
              <h2 style={{ fontSize: 24 }}>{tr('playedGames')}</h2>
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingLeft: 0, listStyle: 'none' }}>
                {sortedAttempts.map((a) => {
                  const isBest = bestAttempt?.id === a.id;
                  const pct = Math.round(Math.max(0, Math.min(1, a.accuracy)) * 100);
                  return (
                    <li key={a.id} style={{ fontSize: 22 }}>
                      <div className="s15-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontWeight: 700 }}>
                          {domainLabel(locale, a.domain as KnownDomain)}
                        </span>
                        <span style={{ color: colors.inkSoft }}>
                          {pct}%{firstTestLevels ? '' : ` · ${tr('level')} ${a.level}`}
                        </span>
                      </div>
                      <div className="s15-skill-bar" aria-hidden="true">
                        <div
                          className={`s15-skill-fill${isBest ? ' s15-skill-fill-best' : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {isBest ? (
                        <span className="s15-chip" style={{ marginTop: 6 }}>
                          ★ {tr('bestToday')}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
            <div style={{ marginBottom: layout.spacing.md }}>
              <BigButton
                label={tr('shareToday')}
                variant="secondary"
                onClick={shareResult}
                fullWidth
                testId="share-result"
                style={{ fontSize: 24, minHeight: 72 }}
              />
              {shareState === 'copied' ? (
                <p
                  data-testid="share-copied"
                  role="status"
                  style={{ marginTop: 8, marginBottom: 0, textAlign: 'center', color: colors.success, fontWeight: 700 }}
                >
                  {tr('shareCopied')}
                </p>
              ) : null}
            </div>
            <BigButton
              label={tr('finish')}
              onClick={() => router.push('/play')}
              fullWidth
              testId="session-finish"
              style={{ fontSize: 28, minHeight: 84 }}
            />
          </div>
        ) : phase === 'intro' && game && step ? (
          <Card testId="step-intro">
            <span className="s15-chip" style={{ marginBottom: 10 }}>
              {game.title[locale]}
            </span>
            <h1 style={{ fontSize: 32, color: colors.ink, marginTop: 10 }}>{game.title[locale]}</h1>
            <div
              data-testid="safety-card"
              style={{
                background: colors.coralSoft,
                border: `${layout.borderWidth}px solid ${colors.coral}`,
                borderRadius: layout.radius,
                padding: layout.spacing.md,
                marginBottom: layout.spacing.md,
              }}
            >
              <h2 style={{ fontSize: 24, color: colors.ink }}>{SAFETY_CARD.title[locale]}</h2>
              <SpokenText
                text={SAFETY_CARD.body[locale]}
                onSpeak={(text) => speak(text)}
                speakLabel={tr('readAloud')}
              />
            </div>
            <SpokenText
              text={game.instructions[locale]}
              onSpeak={(text) => speak(text)}
              speakLabel={tr('readAloud')}
            />
            <div style={{ marginTop: layout.spacing.lg }}>
              <BigButton
                label={SAFETY_CARD.ok[locale]}
                onClick={() => setPhase('play')}
                fullWidth
                testId="safety-ok"
                style={{ fontSize: 26, minHeight: 78 }}
                icon={<span aria-hidden="true">▶</span>}
              />
            </div>
          </Card>
        ) : game ? (
          <Card>
            <PlayStep
              key={stepKey(step, stepIndex)}
              game={game}
              startLevels={startLevels}
              seed={`${plan.id}-${stepIndex}-${step.gameId}`}
              onAttempt={handleAttempt}
              onPoints={handlePoints}
            />
          </Card>
        ) : null}
      </main>
    </Page>
  );
}
