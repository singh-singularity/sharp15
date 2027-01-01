'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  DIN_CONFIG,
  DIN_DISCLAIMER,
  DIN_RESULT_TEXT,
  createRng,
  dinSnrForTrial,
  evaluateDin,
  generateListenQuestion,
  type DinOutcome,
  type DinTrial,
  type ListenQuestion,
  type Rng,
} from '@sharp15/core';
import {
  BigButton,
  Card,
  KindFeedback,
  SpokenText,
  colors,
  layout,
} from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page, useRequireProfile } from '@/components/AppHeader';
import { noiseGainForSnr, playTone, startNoise, unlockAudio, type NoiseHandle } from '@/lib/audio';
import { uid } from '@/lib/store';

type Phase = 'intro' | 'calibrate' | 'trial' | 'done';

function HearingInner() {
  const ok = useRequireProfile();
  const router = useRouter();
  const { state, locale, tr, speak, addHearingCheck } = useApp();
  const [phase, setPhase] = useState<Phase>('intro');
  const [headphones, setHeadphones] = useState(false);
  const [quietRoom, setQuietRoom] = useState(false);
  const [trials, setTrials] = useState<DinTrial[]>([]);
  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState<ListenQuestion>(() =>
    generateListenQuestion(createRng('din-pre'), 1),
  );
  const [entry, setEntry] = useState('');
  const [played, setPlayed] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'retry' | null>(null);
  const [outcome, setOutcome] = useState<DinOutcome | null>(null);
  const rngRef = useRef<Rng | null>(null);
  const noiseRef = useRef<NoiseHandle | null>(null);
  const noiseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopNoise = useCallback(() => {
    if (noiseTimerRef.current) {
      clearTimeout(noiseTimerRef.current);
      noiseTimerRef.current = null;
    }
    noiseRef.current?.stop();
    noiseRef.current = null;
  }, []);

  useEffect(() => stopNoise, [stopNoise]);

  const lastCheck = state.hearingChecks[state.hearingChecks.length - 1];
  const dateText = useMemo(() => {
    if (!lastCheck) return '';
    return new Date(lastCheck.at).toLocaleDateString(locale === 'hi' ? 'hi-IN' : 'en-IN');
  }, [lastCheck, locale]);

  if (!ok) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  const begin = () => {
    unlockAudio();
    stopNoise();
    rngRef.current = createRng(`din-${Date.now()}`);
    setTrials([]);
    setIndex(0);
    setQuestion(generateListenQuestion(rngRef.current, 1));
    setEntry('');
    setPlayed(false);
    setFeedback(null);
    setOutcome(null);
    setPhase('calibrate');
  };

  const playCalibration = () => {
    unlockAudio();
    playTone(1000, 900, 0.5);
  };

  const startTrials = () => {
    unlockAudio();
    stopNoise();
    setPhase('trial');
  };

  const playQuestion = () => {
    const snr = dinSnrForTrial(index, trials);
    unlockAudio();
    stopNoise();
    noiseRef.current = startNoise(noiseGainForSnr(snr));
    setPlayed(true);
    // Speak the question over the noise. The small delay lets the noise start first.
    window.setTimeout(() => speak(question.spoken[locale]), 500);
    noiseTimerRef.current = setTimeout(() => {
      noiseRef.current?.stop();
      noiseRef.current = null;
    }, 7500);
  };

  const pressDigit = (n: number) => {
    if (feedback || !played) return;
    setEntry((prev) => {
      if (prev.length >= 2) return prev;
      if (prev === '' || prev === '0') return String(n);
      return prev + String(n);
    });
  };

  const submitAnswer = () => {
    if (feedback || !played || entry === '') return;
    const snr = dinSnrForTrial(index, trials);
    const correct = Number(entry) === question.answer;
    setTrials((prev) => [...prev, { snrDb: snr, correct, heard: entry }]);
    setFeedback(correct ? 'correct' : 'retry');
    stopNoise();
  };

  const nextTrial = () => {
    setFeedback(null);
    setEntry('');
    setPlayed(false);
    const nextIndex = index + 1;
    if (nextIndex >= DIN_CONFIG.triplets) {
      const result = evaluateDin(trials);
      setOutcome(result);
      setPhase('done');
      addHearingCheck({
        id: uid('h'),
        at: new Date().toISOString(),
        result: result.result,
        snrDb: result.snrDb,
      });
      speak(`${DIN_RESULT_TEXT[result.result][locale]} ${DIN_DISCLAIMER[locale]}`);
      return;
    }
    setIndex(nextIndex);
    setQuestion(generateListenQuestion(rngRef.current ?? createRng(`din-${Date.now()}`), 1));
    setEntry('');
  };

  return (
    <Page>
      <AppHeader backHref="/play" title={tr('hearingTitle')} />
      <main data-testid="hearing">
        {phase === 'intro' ? (
          <Card testId="hearing-intro">
            <SpokenText
              as="h1"
              text={tr('hearingTitle')}
              onSpeak={(text) => speak(text)}
              speakLabel={tr('readAloud')}
              size="xl"
            />
            <SpokenText
              text={tr('hearingIntro')}
              onSpeak={(text) => speak(text)}
              speakLabel={tr('readAloud')}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, margin: '16px 0' }}>
              <BigButton
                label={`${headphones ? '✓ ' : ''}${tr('headphones')}`}
                variant={headphones ? 'primary' : 'secondary'}
                onClick={() => setHeadphones((v) => !v)}
                fullWidth
                testId="headphones"
              />
              <BigButton
                label={`${quietRoom ? '✓ ' : ''}${tr('quietRoom')}`}
                variant={quietRoom ? 'primary' : 'secondary'}
                onClick={() => setQuietRoom((v) => !v)}
                fullWidth
                testId="quiet-room"
              />
            </div>
            <BigButton
              label={tr('hearingStart')}
              onClick={begin}
              disabled={!headphones || !quietRoom}
              fullWidth
              testId="hearing-start"
              style={{ fontSize: 26, minHeight: 78 }}
            />
            {lastCheck ? (
              <p style={{ fontSize: 20, marginTop: 12, marginBottom: 0 }} data-testid="last-check">
                {tr('lastCheck', {
                  date: dateText,
                  result: tr(lastCheck.result === 'fine' ? 'resultFine' : 'resultSee'),
                })}
              </p>
            ) : null}
            <p style={{ fontSize: 19, color: colors.inkSoft, marginTop: 12, marginBottom: 0 }}>
              {tr('hearingDisclaimer')}
            </p>
          </Card>
        ) : null}

        {phase === 'calibrate' ? (
          <Card testId="hearing-calibrate">
            <h1 style={{ fontSize: 30 }}>{tr('calibration')}</h1>
            <div className="s15-grid-2" style={{ marginTop: 16 }}>
              <BigButton label={tr('play')} variant="secondary" onClick={playCalibration} testId="calibration-play" />
              <BigButton label={tr('calibrationDone')} onClick={startTrials} testId="calibration-done" />
            </div>
          </Card>
        ) : null}

        {phase === 'trial' ? (
          <Card testId="hearing-trial">
            <div className="s15-row" style={{ justifyContent: 'space-between' }}>
              <span className="s15-chip">
                {tr('hearingProgress', { current: index + 1, total: DIN_CONFIG.triplets })}
              </span>
              <span className="s15-chip">
                {tr('level')}: {dinSnrForTrial(index, trials)} dB
              </span>
            </div>

            {feedback ? (
              <div style={{ marginTop: 16 }}>
                <KindFeedback
                  kind={feedback}
                  title={feedback === 'correct' ? tr('correctTitle') : tr('retryTitle')}
                  message={feedback === 'correct' ? tr('correctBody') : tr('retryBody')}
                />
                <div style={{ marginTop: 16 }}>
                  <BigButton
                    label={tr('next')}
                    onClick={nextTrial}
                    fullWidth
                    testId="din-next"
                  />
                </div>
              </div>
            ) : (
              <>
                <p style={{ fontSize: 24, fontWeight: 700, marginTop: 16 }}>{tr('sayNow')}</p>
                {!played ? (
                  <BigButton
                    label={tr('playDigits')}
                    onClick={playQuestion}
                    fullWidth
                    testId="din-play"
                    icon={<span aria-hidden="true">🔊</span>}
                  />
                ) : (
                  <>
                    <p style={{ fontSize: 22 }}>{tr('whichDigits')}</p>
                    {entry.length === 0 ? (
                      <div style={{ marginBottom: 10 }}>
                        <BigButton
                          label={tr('hearingReplay')}
                          variant="secondary"
                          onClick={playQuestion}
                          fullWidth
                          testId="din-replay"
                          icon={<span aria-hidden="true">🔊</span>}
                        />
                      </div>
                    ) : null}
                    <div
                      data-testid="din-entry"
                      aria-live="polite"
                      style={{
                        textAlign: 'center',
                        fontSize: 52,
                        fontWeight: 800,
                        letterSpacing: 4,
                        color: colors.teal,
                        minHeight: 72,
                      }}
                    >
                      {entry === '' ? (
                        <span style={{ color: colors.inkSoft, fontSize: 26 }}>
                          {tr('typeAnswer')}
                        </span>
                      ) : (
                        entry
                      )}
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                        gap: 8,
                      }}
                    >
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <BigButton
                          key={n}
                          label={String(n)}
                          variant="secondary"
                          onClick={() => pressDigit(n)}
                          disabled={entry.length >= 2}
                          testId={`digit-${n}`}
                          style={{ minWidth: 0, padding: '8px 0', fontSize: 30 }}
                        />
                      ))}
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <BigButton
                        label={tr('numbersCheck')}
                        onClick={submitAnswer}
                        disabled={entry === ''}
                        fullWidth
                        testId="din-check"
                        style={{ fontSize: 26, minHeight: 72 }}
                      />
                    </div>
                    <div style={{ textAlign: 'center', marginTop: 4 }}>
                      <button
                        type="button"
                        className="s15-skip"
                        onClick={() => setEntry('')}
                        data-testid="hearing-clear"
                      >
                        {tr('hearingClear')}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </Card>
        ) : null}

        {phase === 'done' && outcome ? (
          <Card testId="hearing-done">
            <h1 style={{ fontSize: 32 }}>{tr('hearingTitle')}</h1>
            <p
              data-testid="hearing-result"
              style={{ fontSize: 28, fontWeight: 800, color: colors.teal }}
            >
              {outcome.result === 'fine' ? tr('resultFine') : tr('resultSee')}
            </p>
            <p style={{ fontSize: 22 }}>{DIN_RESULT_TEXT[outcome.result][locale]}</p>
            <p
              style={{
                fontSize: 20,
                color: colors.inkSoft,
                background: colors.coralSoft,
                border: `${layout.borderWidth}px solid ${colors.coral}`,
                borderRadius: layout.radius,
                padding: layout.spacing.sm,
              }}
            >
              {DIN_DISCLAIMER[locale]}
            </p>
            <div className="s15-grid-2">
              <BigButton
                label={tr('finish')}
                onClick={() => router.push('/play')}
                fullWidth
                testId="hearing-finish"
              />
              <BigButton
                label={tr('hearingStart')}
                variant="secondary"
                onClick={begin}
                fullWidth
                testId="hearing-again"
              />
            </div>
          </Card>
        ) : null}
      </main>
    </Page>
  );
}

export default function HearingPage() {
  return (
    <AppProvider>
      <HearingInner />
    </AppProvider>
  );
}
