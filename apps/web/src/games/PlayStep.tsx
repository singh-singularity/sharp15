'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  POINTS_PER_CORRECT,
  SkillLadders,
  createRng,
  makeTrialEvent,
  presetFor,
  questionPoints,
  type GameDefinition,
  type GameEvent,
  type Result,
  type Rng,
} from '@sharp15/core';
import { KindFeedback, colors, domainLabel, type KnownDomain } from '@sharp15/ui/web';
import { useApp } from '@/components/AppContext';
import { RoundView, type RoundResult } from './RoundView';

export interface PlayStepProps {
  game: GameDefinition<any>;
  /** Starting level for each skill area, or one number for every area. */
  startLevels: number | Readonly<Record<string, number>>;
  seed: string;
  onAttempt: (result: Result, events: GameEvent[]) => void;
  /** Called after each question with the points it earned (0 for a miss). */
  onPoints?: (points: number) => void;
}

interface RunState {
  trial: number;
  domain: string;
  level: number;
  round: any;
}

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Runs one game attempt: adaptive rounds, kind feedback, and one scored
 * attempt at the end. Each skill area has its own ladder: three correct in a
 * row go up a level in that area (a fast correct answer counts double); two
 * misses in a row go down.
 */
export function PlayStep({ game, startLevels, seed, onAttempt, onPoints }: PlayStepProps) {
  const { tr, speak, speaking, locale } = useApp();
  const total = game.rounds;
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;
  const spokeAtRef = useRef(0);

  const rngRef = useRef<Rng | null>(null);
  const laddersRef = useRef<SkillLadders | null>(null);
  const eventsRef = useRef<GameEvent[]>([]);
  const startedRef = useRef(clock());
  const pendingRef = useRef(false);
  const doneRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onAttemptRef = useRef(onAttempt);
  onAttemptRef.current = onAttempt;
  const onPointsRef = useRef(onPoints);
  onPointsRef.current = onPoints;

  if (!rngRef.current) rngRef.current = createRng(seed);
  if (!laddersRef.current) laddersRef.current = new SkillLadders(startLevels, 4, game.ladder);

  const domainAt = (trial: number) => game.domainAt?.(trial) ?? game.domain;

  const [run, setRun] = useState<RunState>(() => {
    const domain = domainAt(0);
    const level = laddersRef.current!.levelFor(domain);
    return { trial: 0, domain, level, round: game.createRound(level, rngRef.current!, 0) };
  });
  const [feedback, setFeedback] = useState<'correct' | 'retry' | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const [earnedPoints, setEarnedPoints] = useState(0);
  const [lastPoints, setLastPoints] = useState(0);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleResult = useCallback(
    (result: RoundResult) => {
      if (pendingRef.current || doneRef.current) return;
      pendingRef.current = true;
      const t = Math.round(clock() - startedRef.current);
      const fastMs = game.fastMs ?? 2500;
      const fast =
        result.correct &&
        typeof result.reactionMs === 'number' &&
        result.reactionMs > 0 &&
        result.reactionMs <= fastMs;
      const mix = run.round?.mix as { gameId: string } | undefined;
      const extra = {
        ...(result.extra ?? {}),
        ...(mix ? { mixDomain: run.domain, mixGame: mix.gameId } : {}),
      };
      eventsRef.current.push(makeTrialEvent(result.correct, t, result.reactionMs, extra));
      const earnedNow = questionPoints({ correct: result.correct, fast });
      setLastPoints(earnedNow);
      setEarnedPoints((prev) => prev + earnedNow);
      if (earnedNow > 0) onPointsRef.current?.(earnedNow);
      setFeedback(result.correct ? 'correct' : 'retry');
      speak(
        result.correct
          ? `${tr('correctTitle')} ${tr('correctBody')}`
          : `${tr('retryTitle')} ${tr('retryBody')}`,
      );
      spokeAtRef.current = clock();
      const advance = () => {
        // Do not cut the spoken feedback short with the next round's prompt.
        if (speakingRef.current && clock() - spokeAtRef.current < 6000) {
          timerRef.current = setTimeout(advance, 150);
          return;
        }
        // Games with their own per-question adaptation (the first test) hear the answer first.
        game.onAnswer?.(run.trial, result.correct, result.reactionMs);
        const ladders = laddersRef.current!;
        const levelBefore = ladders.levelFor(run.domain);
        const currentLevel = ladders.record(run.domain, result.correct, { fast });
        setLeveledUp(currentLevel > levelBefore);
        const nextTrial = run.trial + 1;
        if (nextTrial >= total) {
          doneRef.current = true;
          const scored = game.score(eventsRef.current, {
            level: currentLevel,
            levels: ladders.levels(),
          });
          onAttemptRef.current(scored, eventsRef.current);
          return;
        }
        const nextDomain = domainAt(nextTrial);
        const nextLevel = ladders.levelFor(nextDomain);
        const nextRound = game.createRound(nextLevel, rngRef.current!, nextTrial);
        startedRef.current = clock();
        setFeedback(null);
        setRun({ trial: nextTrial, domain: nextDomain, level: nextLevel, round: nextRound });
        pendingRef.current = false;
      };
      timerRef.current = setTimeout(advance, result.correct ? 1100 : 1700);
    },
    [game, run, speak, total, tr],
  );

  return (
    <div data-testid="play-step" data-game={game.id}>
      <div
        className="s15-row"
        style={{ justifyContent: 'space-between', marginBottom: 8 }}
      >
        <span className="s15-chip" data-testid="round-progress">
          {tr('round', { current: Math.min(total, run.trial + 1), total })}
        </span>
        <span className="s15-chip" data-testid="round-level">
          {tr(
            presetFor(run.level) === 'gentle'
              ? 'zoneGentle'
              : presetFor(run.level) === 'steady'
                ? 'zoneSteady'
                : 'zoneStretch',
          )}
        </span>
        <span className="s15-chip" data-testid="round-points">
          ⚡ {earnedPoints}
        </span>
      </div>
      <div
        className="s15-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(total, run.trial + (feedback ? 1 : 0))}
        aria-label={tr('round', { current: Math.min(total, run.trial + 1), total })}
        data-testid="round-bar"
      >
        <div
          className="s15-progress-fill"
          style={{ width: `${(Math.min(total, run.trial + (feedback ? 1 : 0)) / total) * 100}%` }}
        />
      </div>
      <div className="s15-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="s15-muted" style={{ fontSize: 18, fontWeight: 700 }}>
          ⚡ {tr('energy')}
        </span>
        {feedback && lastPoints > 0 ? (
          <span
            data-testid="points-earned"
            style={{ fontSize: 20, fontWeight: 800, color: colors.success }}
          >
            {tr('pointsEarned', { n: lastPoints })}
          </span>
        ) : null}
      </div>
      <div
        className="s15-energy"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total * POINTS_PER_CORRECT}
        aria-valuenow={Math.min(total * POINTS_PER_CORRECT, earnedPoints)}
        aria-label={tr('energy')}
        data-testid="energy-bar"
      >
        <div
          className="s15-energy-fill"
          style={{
            width: `${Math.min(100, (earnedPoints / Math.max(1, total * POINTS_PER_CORRECT)) * 100)}%`,
          }}
        />
      </div>
      {!feedback && run.round?.mix ? (
        <div className="s15-row" style={{ marginBottom: 10 }}>
          <span className="s15-chip" data-testid="mix-skill">
            {domainLabel(locale, run.domain as KnownDomain)} · {run.round.mix.title[locale]}
          </span>
        </div>
      ) : null}
      {feedback ? (
        <div
          data-testid="feedback"
          data-kind={feedback}
          className={feedback === 'correct' ? 's15-celebrate' : 's15-pop'}
          style={{ marginTop: 16 }}
        >
          {leveledUp && feedback === 'correct' ? (
            <span
              className="s15-chip"
              data-testid="level-up"
              style={{ display: 'inline-flex', marginBottom: 10 }}
            >
              ↑ {tr('levelUp')}
            </span>
          ) : null}
          <KindFeedback
            kind={feedback}
            title={feedback === 'correct' ? tr('correctTitle') : tr('retryTitle')}
            message={feedback === 'correct' ? tr('correctBody') : tr('retryBody')}
          />
        </div>
      ) : (
        <RoundView
          key={`${game.id}-${run.trial}`}
          game={game}
          round={run.round}
          trial={run.trial}
          onResult={handleResult}
        />
      )}
    </div>
  );
}
