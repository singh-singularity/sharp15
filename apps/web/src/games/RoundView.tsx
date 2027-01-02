'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createWebRecognizer,
  matchAnswer,
  startsWithLetter,
  uniqueWords,
  type Recognizer,
} from '@sharp15/voice';
import {
  exampleForBankType,
  loc,
  STROOP_COLOURS,
  type ChoiceRound,
  type GameDefinition,
  type Localized,
  type StroopColour,
} from '@sharp15/core';
import {
  BigButton,
  Card,
  ProgressRing,
  colors,
  layout,
  type Locale,
  type StringKey,
} from '@sharp15/ui/web';
import { playNotes, playTone } from '@/lib/audio';
import { useApp } from '@/components/AppContext';
import { CameraReferee } from '@/components/CameraReferee';

export interface RoundResult {
  correct: boolean;
  reactionMs?: number;
  extra?: Record<string, unknown>;
}

type Tr = (key: StringKey, vars?: Record<string, string | number>) => string;

interface ViewProps {
  round: any;
  trial: number;
  onResult: (result: RoundResult) => void;
}

interface RoundCtx {
  locale: Locale;
  tr: Tr;
  speak: (text: string) => void;
}

function useRoundCtx(): RoundCtx {
  const { locale, tr, speak } = useApp();
  return useMemo<RoundCtx>(() => ({ locale, tr, speak }), [locale, tr, speak]);
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Join spoken parts into one sentence without doubling a full stop. */
function joinSpeech(...parts: string[]): string {
  let out = '';
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (!out) {
      out = part;
      continue;
    }
    out = `${out}${/[.!?।…]$/.test(out) ? '' : '.'} ${part}`;
  }
  return out;
}

function useDone() {
  const doneRef = useRef(false);
  const spend = useCallback(() => {
    if (doneRef.current) return false;
    doneRef.current = true;
    return true;
  }, []);
  return spend;
}

function OptionButtons({
  options,
  onPick,
  disabled,
  testIdPrefix = 'option',
}: {
  options: ChoiceRound['options'];
  onPick: (index: number) => void;
  disabled?: boolean;
  testIdPrefix?: string;
}) {
  const { locale } = useApp();
  return (
    <div className="s15-grid-2" style={{ marginTop: 12 }}>
      {options.map((option, index) => {
        const label = option.label[locale];
        const emojiOnly = Boolean(option.emoji) && label === option.emoji;
        return (
          <BigButton
            key={index}
            label={label}
            icon={
              option.emoji && !emojiOnly ? (
                <span style={{ fontSize: 36 }}>{option.emoji}</span>
              ) : undefined
            }
            onClick={() => onPick(index)}
            disabled={disabled}
            fullWidth
            variant="secondary"
            testId={`${testIdPrefix}-${index}`}
            ariaLabel={emojiOnly ? `${label} (${index + 1})` : `${label}${option.emoji ? ` ${option.emoji}` : ''}`}
            style={{ minHeight: 78, fontSize: emojiOnly ? 42 : 24 }}
          />
        );
      })}
    </div>
  );
}

/* ---------------------------------- choice --------------------------------- */

function ChoiceView({ round, onResult }: ViewProps) {
  const round$ = round as ChoiceRound;
  const { locale, tr, speak } = useRoundCtx();
  const displayText = round$.displayLocalized ? round$.displayLocalized[locale] : round$.display;
  const hasReveal = Boolean(round$.revealMs && displayText);
  const [showOptions, setShowOptions] = useState(!hasReveal);
  const [showExample, setShowExample] = useState(false);
  const startRef = useRef(now());
  const remainingMsRef = useRef(round$.revealMs ?? 0);
  const spend = useDone();
  const spokeRef = useRef(false);
  const typeId = (round as { typeId?: Parameters<typeof exampleForBankType>[0] }).typeId;
  const example = typeId ? exampleForBankType(typeId, round$) : null;

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(displayText ?? '', round$.prompt[locale]));
  }, [displayText, locale, round$, speak]);

  // The reveal timer must be set again after every cleanup (for example React Strict Mode
  // in dev runs the effect twice), or the options would never appear. While the example
  // panel is open the timer pauses, so the player does not lose the pictures.
  useEffect(() => {
    if (!hasReveal || showOptions || showExample) return undefined;
    if (remainingMsRef.current <= 0) {
      startRef.current = now();
      setShowOptions(true);
      return undefined;
    }
    const startedAt = now();
    const id = setTimeout(() => {
      startRef.current = now();
      setShowOptions(true);
    }, remainingMsRef.current);
    return () => {
      clearTimeout(id);
      remainingMsRef.current = Math.max(0, remainingMsRef.current - (now() - startedAt));
    };
  }, [hasReveal, round$.revealMs, showExample, showOptions]);

  const pick = (index: number) => {
    if (!spend()) return;
    onResult({
      correct: index === round$.correctIndex,
      reactionMs: Math.round(now() - startRef.current),
    });
  };

  const playExample = () => {
    if (!example) return;
    speak(
      joinSpeech(
        example.prompt[locale],
        example.display ?? '',
        `${tr('exampleAnswer')}: ${example.answer[locale]}`,
        ...example.steps.map((step) => step[locale]),
      ),
    );
  };

  return (
    <div data-testid="round" data-kind="choice">
      <div
        className="s15-row"
        style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}
      >
        <div style={{ flex: 1, fontSize: 26, fontWeight: 700, marginBottom: 8 }}>
          {round$.prompt[locale]}
        </div>
        {example ? (
          <button
            type="button"
            data-testid="question-info"
            aria-label={tr('exampleButton')}
            aria-expanded={showExample}
            onClick={() => setShowExample((open) => !open)}
            style={{
              flex: '0 0 auto',
              width: 64,
              height: 64,
              borderRadius: '50%',
              border: `3px solid ${colors.teal}`,
              background: showExample ? colors.teal : colors.surface,
              color: showExample ? '#ffffff' : colors.teal,
              fontSize: 34,
              fontWeight: 800,
              fontFamily: 'Georgia, serif',
              cursor: 'pointer',
            }}
          >
            i
          </button>
        ) : null}
      </div>
      {example && showExample ? (
        <Card
          style={{
            background: colors.tealSoft,
            border: `2px solid ${colors.teal}`,
            marginBottom: 12,
            padding: 16,
          }}
        >
          <div data-testid="question-example">
            <div
              className="s15-row"
              style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <h2 style={{ fontSize: 24, margin: 0 }}>💡 {tr('exampleTitle')}</h2>
              <button
                type="button"
                data-testid="example-close"
                aria-label={tr('exampleClose')}
                onClick={() => setShowExample(false)}
                style={{
                  minWidth: 64,
                  minHeight: 64,
                  borderRadius: 18,
                  border: `2px solid ${colors.border}`,
                  background: colors.surface,
                  color: colors.ink,
                  fontSize: 28,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: 24, fontWeight: 700, margin: '8px 0 4px' }}>
              {example.prompt[locale]}
            </p>
            {example.display ? (
              <div
                data-testid="example-display"
                style={{
                  fontSize: 44,
                  fontWeight: 800,
                  color: colors.teal,
                  textAlign: 'center',
                  margin: '8px 0',
                  lineHeight: 1.25,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {example.display}
              </div>
            ) : null}
            <p style={{ fontSize: 23, margin: '6px 0', fontWeight: 700 }}>
              {tr('exampleAnswer')}: {example.answer[locale]}
            </p>
            <h3 style={{ fontSize: 22, margin: '10px 0 4px' }}>{tr('exampleHowTo')}</h3>
            <ol style={{ margin: 0, paddingLeft: 26, fontSize: 21, lineHeight: 1.45 }}>
              {example.steps.map((step, index) => (
                <li key={index}>{step[locale]}</li>
              ))}
            </ol>
            <div style={{ marginTop: 12 }}>
              <BigButton
                label={tr('examplePlay')}
                icon={<span aria-hidden="true">🔊</span>}
                variant="secondary"
                fullWidth
                onClick={playExample}
                testId="example-play"
              />
            </div>
          </div>
        </Card>
      ) : null}
      {displayText && !(hasReveal && (showOptions || showExample)) ? (
        <div
          data-testid="choice-display"
          style={{
            textAlign: 'center',
            fontSize: hasReveal ? 96 : 40,
            fontWeight: 800,
            color: colors.teal,
            margin: '12px 0',
            lineHeight: 1.25,
            whiteSpace: 'pre-wrap',
          }}
        >
          {displayText}
        </div>
      ) : null}
      {showOptions ? (
        <OptionButtons options={round$.options} onPick={pick} />
      ) : (
        <p className="s15-muted" style={{ textAlign: 'center', fontSize: 24 }}>
          {tr('showing')}
        </p>
      )}
    </div>
  );
}

/* --------------------------------- quick tap -------------------------------- */

function TargetView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  // No countdown and no timeout: the player taps the flower or taps
  // “Not the marigold”. Time is still measured, but it never presses.
  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (
    correct: boolean,
    extra: Record<string, unknown>,
  ) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="target">
      <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>{round.prompt[locale]}</p>
      <button
        type="button"
        data-testid="target-symbol"
        onClick={() =>
          round.isTarget
            ? finish(true, { isTarget: true })
            : finish(false, { isTarget: false, falseTap: true })
        }
        aria-label={`${round.symbol}`}
        style={{
          width: '100%',
          minHeight: 220,
          fontSize: 120,
          lineHeight: 1,
          borderRadius: 24,
          border: `2px solid ${colors.border}`,
          background: colors.surface,
          cursor: 'pointer',
        }}
      >
        {round.symbol}
      </button>
      <div style={{ marginTop: 12 }}>
        <BigButton
          label={round.skipLabel[locale]}
          variant="secondary"
          fullWidth
          onClick={() => finish(!round.isTarget, { isTarget: round.isTarget, choseOther: true })}
          testId="target-skip"
        />
      </div>
    </div>
  );
}

/* ------------------------------- shopping list ------------------------------ */

function MultiSelectView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [phase, setPhase] = useState<'show' | 'distract' | 'select'>('show');
  const [remaining, setRemaining] = useState(round.distractionS);
  const [selected, setSelected] = useState<string[]>([]);
  const selectStartRef = useRef(now());
  const spend = useDone();

  useEffect(() => {
    if (phase === 'show') {
      const names = round.list.map((item: any) => item.label[locale]).join(', ');
      speak(`${round.displayPrompt[locale]} ${names}`);
      const id = setTimeout(() => setPhase('distract'), round.showMs);
      return () => clearTimeout(id);
    }
    if (phase === 'distract') {
      speak(round.distractionPrompt[locale]);
      const total = round.distractionS;
      const started = now();
      setRemaining(total);
      const id = setInterval(() => {
        const left = Math.max(0, total - (now() - started) / 1000);
        setRemaining(left);
        if (left <= 0) {
          clearInterval(id);
          setPhase('select');
        }
      }, 250);
      return () => clearInterval(id);
    }
    selectStartRef.current = now();
    setSelected([]);
    speak(round.prompt[locale]);
    return undefined;
  }, [phase, locale, round, speak]);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const done = () => {
    if (!spend()) return;
    const expected: string[] = round.correctIds;
    const correct =
      selected.length === expected.length && expected.every((id) => selected.includes(id));
    onResult({
      correct,
      reactionMs: Math.round(now() - selectStartRef.current),
      extra: { selected, expected },
    });
  };

  return (
    <div data-testid="round" data-kind="multi-select" data-phase={phase}>
      {phase === 'show' ? (
        <>
          <h2 style={{ fontSize: 26 }}>{round.displayPrompt[locale]}</h2>
          <div className="s15-grid-2" style={{ marginTop: 12 }}>
            {round.list.map((item: any) => (
              <Card key={item.id} style={{ textAlign: 'center', padding: 16 }}>
                <div style={{ fontSize: 56 }} aria-hidden="true">
                  {item.emoji}
                </div>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{item.label[locale]}</div>
              </Card>
            ))}
          </div>
        </>
      ) : null}

      {phase === 'distract' ? (
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: 26 }}>{round.distractionPrompt[locale]}</h2>
          <div style={{ margin: '16px 0' }}>
            <ProgressRing
              value={remaining / round.distractionS}
              size={170}
              label={<span style={{ fontSize: 44 }} aria-hidden="true">👀</span>}
              ariaLabel={tr('showing')}
            />
          </div>
          <BigButton
            label={round.readyLabel[locale]}
            onClick={() => setPhase('select')}
            disabled={remaining > round.distractionS - 2}
            testId="multi-ready"
          />
        </div>
      ) : null}

      {phase === 'select' ? (
        <>
          <h2 style={{ fontSize: 26 }}>{round.prompt[locale]}</h2>
          <div className="s15-grid-2" style={{ marginTop: 12 }}>
            {round.items.map((item: any) => {
              const active = selected.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggle(item.id)}
                  aria-pressed={active}
                  data-testid={`multi-item-${item.id}`}
                  style={{
                    minHeight: 96,
                    padding: 12,
                    borderRadius: layout.radius,
                    border: `${layout.borderWidth}px solid ${active ? colors.teal : colors.border}`,
                    background: active ? colors.tealSoft : colors.surface,
                    color: colors.ink,
                    cursor: 'pointer',
                    fontSize: 22,
                    fontWeight: 700,
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: 44, display: 'block' }}>
                    {item.emoji}
                  </span>
                  {item.label[locale]}
                  <span style={{ display: 'block', fontSize: 18, color: colors.inkSoft }}>
                    {active ? '✓' : ' '}
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 16 }}>
            <BigButton label={tr('done')} onClick={done} fullWidth testId="multi-done" />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* --------------------------------- card pairs ------------------------------- */

function BoardView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spokeRef = useRef(false);
  const symbols: string[] = round.symbols;

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
  }, [locale, round, speak]);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  const flip = (index: number) => {
    if (locked || matched.includes(index) || open.includes(index)) return;
    const nextOpen = [...open, index];
    if (nextOpen.length < 2) {
      setOpen(nextOpen);
      return;
    }
    const [a, b] = nextOpen as [number, number];
    const nextMoves = moves + 1;
    setMoves(nextMoves);
    if (symbols[a] === symbols[b]) {
      const nextMatched = [...matched, a, b];
      setMatched(nextMatched);
      setOpen([]);
      if (nextMatched.length === symbols.length) {
        finish(nextMoves <= round.parMoves, { moves: nextMoves, pairs: round.pairs, parMoves: round.parMoves });
      }
    } else {
      setOpen(nextOpen);
      setLocked(true);
      timerRef.current = setTimeout(() => {
        setOpen([]);
        setLocked(false);
      }, 900);
    }
  };

  return (
    <div data-testid="round" data-kind="board">
      <p style={{ fontSize: 24, fontWeight: 700 }}>{round.prompt[locale]}</p>
      <p className="s15-muted" style={{ fontSize: 20 }}>
        {round.pairs} pairs · {moves} moves
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, round.pairs))}, minmax(0, 1fr))`,
          gap: 10,
          marginTop: 12,
        }}
      >
        {symbols.map((symbol, index) => {
          const faceUp = open.includes(index) || matched.includes(index);
          const isMatched = matched.includes(index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => flip(index)}
              aria-label={faceUp ? symbol : 'Hidden card'}
              data-testid={`card-${index}`}
              style={{
                minHeight: 92,
                fontSize: 46,
                borderRadius: layout.radius,
                border: `${layout.borderWidth}px solid ${isMatched ? colors.teal : colors.border}`,
                background: faceUp ? (isMatched ? colors.tealSoft : colors.surface) : colors.teal,
                color: faceUp ? colors.ink : colors.onTeal,
                cursor: 'pointer',
              }}
            >
              {faceUp ? symbol : '?'}
            </button>
          );
        })}
      </div>
      <div style={{ textAlign: 'center', marginTop: 8 }}>
        <button
          type="button"
          className="s15-skip"
          onClick={() => finish(false, { moves, pairs: round.pairs, skipped: true })}
          data-testid="board-skip"
        >
          {tr('skipRound')}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ rangoli sequence ---------------------------- */

function SequenceView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [phase, setPhase] = useState<'watch' | 'repeat'>('watch');
  const [replayKey, setReplayKey] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const startRef = useRef(now());
  const spend = useDone();
  const stepMs = round.playMs + round.gapMs;

  useEffect(() => {
    if (phase !== 'watch') return undefined;
    setActive(null);
    setProgress(0);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    round.sequence.forEach((toneIndex: number, i: number) => {
      timers.push(
        setTimeout(() => {
          setActive(toneIndex);
          playTone(round.tones[toneIndex].freq, round.playMs, 0.3);
        }, i * stepMs),
      );
      timers.push(
        setTimeout(() => {
          setActive((current) => (current === toneIndex ? null : current));
        }, i * stepMs + round.playMs),
      );
    });
    timers.push(
      setTimeout(() => {
        setPhase('repeat');
      }, round.sequence.length * stepMs + 250),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, replayKey, round, stepMs]);

  useEffect(() => {
    if (phase === 'repeat') {
      startRef.current = now();
      speak(round.prompt[locale]);
    }
  }, [phase, locale, round, speak]);

  const tap = (index: number) => {
    if (phase !== 'repeat') return;
    playTone(round.tones[index].freq, 300, 0.3);
    const expected = round.sequence[progress];
    if (index !== expected) {
      if (spend()) {
        onResult({
          correct: false,
          reactionMs: Math.round(now() - startRef.current),
          extra: { span: round.sequence.length, at: progress },
        });
      }
      return;
    }
    const next = progress + 1;
    setProgress(next);
    if (next >= round.sequence.length && spend()) {
      onResult({
        correct: true,
        reactionMs: Math.round(now() - startRef.current),
        extra: { span: round.sequence.length },
      });
    }
  };

  return (
    <div data-testid="round" data-kind="sequence" data-phase={phase}>
      <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>{round.prompt[locale]}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', margin: '12px 0 16px' }}>
        {round.tones.map((tone: any, index: number) => {
          const isActive = active === index;
          return (
            <button
              key={tone.id}
              type="button"
              onClick={() => tap(index)}
              disabled={phase !== 'repeat'}
              aria-label={`${index + 1}`}
              data-testid={`tone-${index}`}
              style={{
                width: 96,
                height: 96,
                borderRadius: '50%',
                background: tone.color,
                border: isActive ? `6px solid ${colors.ink}` : `3px solid ${colors.border}`,
                transform: isActive ? 'scale(1.12)' : 'scale(1)',
                transition: 'transform 150ms ease',
                cursor: phase === 'repeat' ? 'pointer' : 'default',
                opacity: phase === 'repeat' || isActive ? 1 : 0.8,
                color: '#FFFFFF',
                fontSize: 24,
                fontWeight: 800,
              }}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
      {phase === 'repeat' ? (
        <>
          <p style={{ textAlign: 'center', fontSize: 22 }} className="s15-muted">
            {round.sequence.map((_: number, i: number) => (i < progress ? '●' : '○')).join(' ')}
          </p>
          <div style={{ textAlign: 'center' }}>
            <button
              type="button"
              className="s15-skip"
              onClick={() => {
                setPhase('watch');
                setReplayKey((k) => k + 1);
              }}
              data-testid="sequence-replay"
            >
              🔁 {tr('play')}
            </button>
          </div>
        </>
      ) : (
        <p style={{ textAlign: 'center', fontSize: 22 }} className="s15-muted">
          {tr('showing')}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------- stroop ---------------------------------- */

function StroopView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  const wordColour = STROOP_COLOURS[round.word as StroopColour];
  const inkColour = STROOP_COLOURS[round.ink as StroopColour];
  const options = round.options as Array<{ key: StroopColour; label: Localized }>;

  return (
    <div data-testid="round" data-kind="stroop">
      <div style={{ fontSize: 26, fontWeight: 700, marginBottom: 8 }}>{round.prompt[locale]}</div>
      <div
        data-testid="stroop-word"
        style={{
          textAlign: 'center',
          fontSize: 84,
          fontWeight: 900,
          color: inkColour.hex,
          margin: '16px 0',
          letterSpacing: 2,
        }}
      >
        {wordColour.label[locale]}
      </div>
      {/* The answers are colour swatches, not colour names. */}
      <div className="s15-grid-2" data-testid="stroop-options">
        {options.map((o, index) => (
          <button
            key={o.key}
            type="button"
            data-testid={`stroop-option-${index}`}
            aria-label={o.label[locale]}
            onClick={() => {
              if (!spend()) return;
              onResult({
                correct: index === round.correctIndex,
                reactionMs: Math.round(now() - startRef.current),
                extra: { incongruent: round.incongruent },
              });
            }}
            style={{
              minHeight: 96,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: colors.surface,
              border: `${layout.borderWidth}px solid ${colors.border}`,
              borderRadius: 20,
              cursor: 'pointer',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: STROOP_COLOURS[o.key].hex,
                border: '3px solid rgba(0, 0, 0, 0.18)',
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------- rule ----------------------------------- */

function RuleView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.rule.label[locale], round.item.label[locale]));
  }, [locale, round, speak]);

  const answer = (tapped: boolean) => {
    if (!spend()) return;
    onResult({
      correct: tapped === round.shouldTap,
      reactionMs: Math.round(now() - startRef.current),
      extra: { rule: round.rule.key, shouldTap: round.shouldTap },
    });
  };

  return (
    <div data-testid="round" data-kind="rule">
      <Card style={{ background: colors.tealSoft, textAlign: 'center', marginBottom: 12, padding: 14 }}>
        <div style={{ fontSize: 28, fontWeight: 800 }} data-testid="rule-label">
          {round.rule.label[locale]}
        </div>
      </Card>
      <div style={{ textAlign: 'center', fontSize: 110, lineHeight: 1.1, margin: '8px 0' }} aria-hidden="true">
        {round.item.emoji}
      </div>
      <div style={{ textAlign: 'center', fontSize: 24, marginBottom: 8 }}>{round.item.label[locale]}</div>
      <div className="s15-grid-2">
        <BigButton label={round.tapLabel[locale]} onClick={() => answer(true)} fullWidth testId="rule-tap" />
        <BigButton label={round.skipLabel[locale]} onClick={() => answer(false)} fullWidth variant="secondary" testId="rule-skip" />
      </div>
    </div>
  );
}

/* --------------------------------- mirror grid ------------------------------ */

function Grid3({ grid, cell = 50 }: { grid: string; cell?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 6,
        width: cell * 3 + 12,
        margin: '0 auto',
      }}
    >
      {grid.split('').map((ch, i) => (
        <div
          key={i}
          style={{
            width: cell,
            height: cell,
            borderRadius: 10,
            background: ch === '1' ? colors.teal : colors.bg,
            border: `2px solid ${colors.border}`,
          }}
        />
      ))}
    </div>
  );
}

function GridView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  return (
    <div data-testid="round" data-kind="grid">
      <p style={{ fontSize: 24, fontWeight: 700 }}>{round.prompt[locale]}</p>
      <Card style={{ textAlign: 'center', margin: '12px 0' }}>
        <div style={{ fontSize: 20, color: colors.inkSoft, marginBottom: 8 }}>✦</div>
        <Grid3 grid={round.source} cell={56} />
      </Card>
      <div className="s15-grid-2">
        {round.options.map((grid: string, index: number) => (
          <button
            key={index}
            type="button"
            data-testid={`grid-option-${index}`}
            aria-label={`Option ${index + 1}`}
            onClick={() => {
              if (!spend()) return;
              onResult({
                correct: index === round.correctIndex,
                reactionMs: Math.round(now() - startRef.current),
              });
            }}
            style={{
              padding: 14,
              minHeight: 64,
              borderRadius: layout.radius,
              border: `${layout.borderWidth}px solid ${colors.border}`,
              background: colors.surface,
              cursor: 'pointer',
            }}
          >
            <Grid3 grid={grid} cell={44} />
            <span style={{ fontSize: 20, fontWeight: 700, color: colors.teal }}>{index + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------- route ----------------------------------- */

function RouteView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [phase, setPhase] = useState<'show' | 'ask'>('show');
  const startRef = useRef(now());
  const spend = useDone();

  useEffect(() => {
    if (phase === 'show') {
      speak(round.lookPrompt[locale]);
      const id = setTimeout(() => setPhase('ask'), round.showMs);
      return () => clearTimeout(id);
    }
    speak(round.prompt[locale]);
    startRef.current = now();
    return undefined;
  }, [phase, locale, round, speak]);

  const path = round.path as number[];
  const cells = Array.from({ length: 25 }, (_, i) => i);
  const options: ChoiceRound['options'] = round.options.map((o: any) => ({
    label: o.label as Localized,
    emoji: o.emoji as string,
  }));

  return (
    <div data-testid="round" data-kind="route" data-phase={phase}>
      <p style={{ fontSize: 24, fontWeight: 700 }}>
        {phase === 'show' ? round.lookPrompt[locale] : round.prompt[locale]}
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 6,
          margin: '12px 0',
          background: colors.tealSoft,
          padding: 10,
          borderRadius: layout.radiusLarge,
        }}
      >
        {cells.map((cell) => {
          const landmarkIndex = round.map.findIndex((m: any) => m.row * 5 + m.col === cell);
          const landmark = landmarkIndex >= 0 ? round.map[landmarkIndex] : null;
          const stop = path.indexOf(landmarkIndex);
          return (
            <div
              key={cell}
              style={{
                aspectRatio: '1 / 1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                background: colors.surface,
                borderRadius: 12,
                fontSize: 34,
              }}
            >
              {landmark ? <span aria-hidden="true">{landmark.emoji}</span> : null}
              {phase === 'show' && stop >= 0 ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    right: 4,
                    fontSize: 18,
                    fontWeight: 800,
                    color: colors.onTeal,
                    background: colors.teal,
                    borderRadius: 999,
                    minWidth: 26,
                    height: 26,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {stop + 1}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {phase === 'ask' ? (
        <OptionButtons
          options={options}
          testIdPrefix="route-option"
          onPick={(index) => {
            if (!spend()) return;
            onResult({
              correct: index === round.correctIndex,
              reactionMs: Math.round(now() - startRef.current),
            });
          }}
        />
      ) : (
        <p className="s15-muted" style={{ fontSize: 22, textAlign: 'center' }}>
          {tr('showing')}
        </p>
      )}
    </div>
  );
}

/* ------------------------------- speech input ------------------------------- */

function useSpeechInput() {
  const { locale } = useApp();
  const recRef = useRef<Recognizer | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [micAvailable, setMicAvailable] = useState<boolean | null>(null);

  const start = useCallback(
    (handlers: { onFinal: (text: string) => void; onEnd?: (canContinue: boolean) => void }): boolean => {
      if (!recRef.current) recRef.current = createWebRecognizer();
      const rec = recRef.current;
      if (!rec.available) {
        setMicAvailable(false);
        return false;
      }
      setMicAvailable(true);
      setTranscript('');
      setListening(true);
      let fatal = false;
      let reported = false;
      const finish = () => {
        if (reported) return;
        reported = true;
        setListening(false);
        handlers.onEnd?.(!fatal);
      };
      rec.start({
        locale,
        onResult: (result) => {
          if (!result.transcript) return;
          setTranscript(result.transcript);
          if (result.isFinal) handlers.onFinal(result.transcript);
        },
        onEnd: finish,
        onError: (code) => {
          // Silence or a stopped recording can be retried. Anything else means the mic will not work.
          if (code !== 'no-speech' && code !== 'aborted') {
            fatal = true;
            setMicAvailable(false);
          }
          finish();
        },
      });
      return true;
    },
    [locale],
  );

  const stop = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  useEffect(
    () => () => {
      recRef.current?.stop();
    },
    [],
  );

  return { listening, transcript, micAvailable, start, stop };
}

/* ------------------------------- name it aloud ------------------------------ */

function VoiceView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const input = useSpeechInput();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);
  const [micTried, setMicTried] = useState(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.prompt[locale], round.clue[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    input.stop();
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  const onFinal = (text: string) => {
    const m = matchAnswer(text, round.accepted);
    finish(m.matched, { heard: text, score: m.score, via: 'voice' });
  };

  const options: ChoiceRound['options'] = round.fallbackOptions.map((word: string) => ({
    label: loc(word, word),
  }));

  return (
    <div data-testid="round" data-kind="voice">
      <div style={{ textAlign: 'center', fontSize: 96, lineHeight: 1.1 }} aria-hidden="true">
        {round.emoji}
      </div>
      <div style={{ fontSize: 26, fontWeight: 700, textAlign: 'center', marginBottom: 4 }}>
        {round.prompt[locale]}
      </div>
      <p style={{ textAlign: 'center', fontSize: 24, marginBottom: 12 }}>{round.clue[locale]}</p>
      <BigButton
        label={input.listening ? tr('listening') : tr('sayIt')}
        icon={<span aria-hidden="true">🎤</span>}
        onClick={() => {
          if (input.listening) return;
          setMicTried(true);
          input.start({ onFinal });
        }}
        fullWidth
        testId="voice-answer"
      />
      {input.transcript ? (
        <p role="status" aria-live="polite" style={{ textAlign: 'center', fontSize: 24, marginTop: 8 }}>
          “{input.transcript}”
        </p>
      ) : null}
      {micTried && input.micAvailable === false ? (
        <p role="status" style={{ textAlign: 'center', fontSize: 20, color: colors.inkSoft, marginTop: 8 }}>
          {tr('micUnavailable')}
        </p>
      ) : null}
      <p className="s15-muted" style={{ fontSize: 20, marginTop: 12 }}>
        {tr('tapTheAnswer')}
      </p>
      <OptionButtons
        options={options}
        testIdPrefix="voice-option"
        onPick={(index) => {
          const picked = round.fallbackOptions[index] as string;
          const m = matchAnswer(picked, round.accepted);
          finish(m.matched, { picked, via: 'touch' });
        }}
      />
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        <button type="button" className="s15-skip" onClick={() => finish(false, { skipped: true })} data-testid="voice-skip">
          {tr('letUsTryAnother')}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------- word chain -------------------------------- */

function ChainView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const input = useSpeechInput();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);
  const [micTried, setMicTried] = useState(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    input.stop();
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  const onFinal = (text: string) => {
    finish(startsWithLetter(text, round.letter), { heard: text, via: 'voice' });
  };

  const options: ChoiceRound['options'] = round.fallbackOptions.map((word: string) => ({
    label: loc(word, word),
  }));

  return (
    <div data-testid="round" data-kind="chain">
      <div style={{ textAlign: 'center', fontSize: 56, fontWeight: 800, color: colors.teal }} data-testid="chain-word">
        {round.startWord} → ?
      </div>
      <p style={{ textAlign: 'center', fontSize: 26, fontWeight: 700 }}>{round.prompt[locale]}</p>
      <p style={{ textAlign: 'center', fontSize: 22 }} className="s15-muted">
        {round.hint[locale]}
      </p>
      <BigButton
        label={input.listening ? tr('listening') : tr('sayIt')}
        icon={<span aria-hidden="true">🎤</span>}
        onClick={() => {
          if (input.listening) return;
          setMicTried(true);
          input.start({ onFinal });
        }}
        fullWidth
        testId="chain-answer"
      />
      {input.transcript ? (
        <p role="status" aria-live="polite" style={{ textAlign: 'center', fontSize: 24, marginTop: 8 }}>
          “{input.transcript}” {startsWithLetter(input.transcript, round.letter) ? '✓' : ''}
        </p>
      ) : null}
      {micTried && input.micAvailable === false ? (
        <p role="status" style={{ textAlign: 'center', fontSize: 20, color: colors.inkSoft, marginTop: 8 }}>
          {tr('micUnavailable')}
        </p>
      ) : null}
      <p className="s15-muted" style={{ fontSize: 20, marginTop: 12 }}>
        {tr('tapTheAnswer')}
      </p>
      <OptionButtons
        options={options}
        testIdPrefix="chain-option"
        onPick={(index) => {
          const picked = round.fallbackOptions[index] as string;
          finish(startsWithLetter(picked, round.letter), { picked, via: 'touch' });
        }}
      />
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        <button type="button" className="s15-skip" onClick={() => finish(false, { skipped: true })} data-testid="chain-skip">
          {tr('letUsTryAnother')}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ category fluency ---------------------------- */

function FluencyView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const input = useSpeechInput();
  const [remaining, setRemaining] = useState<number>(round.durationS);
  const [words, setWords] = useState<string[]>([]);
  const [active, setActive] = useState(false);
  const [micTried, setMicTried] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const activeRef = useRef(false);
  const wordsRef = useRef<string[]>([]);
  const spokeRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const finish = useCallback(
    (correct: boolean, extra: Record<string, unknown>) => {
      if (!spend()) return;
      activeRef.current = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
      input.stop();
      onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
    },
    [input, onResult, spend],
  );

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  useEffect(() => {
    const started = now();
    const id = setInterval(() => {
      const left = Math.max(0, round.durationS - (now() - started) / 1000);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(id);
        const unique = uniqueWords(wordsRef.current);
        finish(unique.length >= round.minItems, {
          count: unique.length,
          words: unique.slice(0, 30),
          timedOut: true,
        });
      }
    }, 250);
    intervalRef.current = id;
    return () => clearInterval(id);
  }, [finish, round]);

  const beginMic = () => {
    setMicTried(true);
    activeRef.current = true;
    setActive(true);
    const startRec = () => {
      const started = input.start({
        onFinal: (text) => {
          wordsRef.current = [...wordsRef.current, text];
          setWords(uniqueWords(wordsRef.current));
        },
        onEnd: (canContinue) => {
          if (activeRef.current && canContinue) startRec();
          else {
            activeRef.current = false;
            setActive(false);
          }
        },
      });
      if (!started) {
        activeRef.current = false;
        setActive(false);
      }
    };
    startRec();
  };

  const options: ChoiceRound['options'] = [
    { label: round.selfReportYes as Localized },
    { label: round.selfReportNo as Localized },
  ];

  return (
    <div data-testid="round" data-kind="fluency">
      <h2 style={{ fontSize: 28, textAlign: 'center' }}>{round.category[locale]}</h2>
      <p style={{ fontSize: 22, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <div style={{ textAlign: 'center', margin: '8px 0' }}>
        <ProgressRing
          value={remaining / round.durationS}
          size={150}
          label={<span style={{ fontSize: 34 }}>{Math.ceil(remaining)}</span>}
          ariaLabel={tr('timeLeft')}
        />
      </div>
      <BigButton
        label={input.listening ? tr('listening') : tr('sayIt')}
        icon={<span aria-hidden="true">🎤</span>}
        onClick={() => {
          if (!active) beginMic();
        }}
        fullWidth
        testId="fluency-mic"
      />
      {micTried && input.micAvailable === false ? (
        <>
          <p role="status" style={{ textAlign: 'center', fontSize: 20, color: colors.inkSoft, marginTop: 8 }}>
            {tr('micUnavailable')}
          </p>
          <p className="s15-muted" style={{ fontSize: 20, marginTop: 12 }}>
            {tr('howMany')}
          </p>
          <OptionButtons
            options={options}
            testIdPrefix="fluency-self"
            onPick={(index) => {
              const unique = uniqueWords(wordsRef.current);
              finish(index === 0, { count: index === 0 ? Math.max(round.minItems, unique.length) : unique.length, via: 'self-report' });
            }}
          />
        </>
      ) : null}
      {words.length > 0 ? (
        <div className="s15-row" style={{ marginTop: 10, justifyContent: 'center' }} aria-live="polite">
          {words.map((word) => (
            <span key={word} className="s15-chip">
              {word}
            </span>
          ))}
        </div>
      ) : null}
      <div style={{ marginTop: 12 }}>
        <BigButton
          label={round.doneLabel[locale]}
          variant="secondary"
          fullWidth
          onClick={() => {
            const unique = uniqueWords(wordsRef.current);
            finish(unique.length >= round.minItems, { count: unique.length, words: unique.slice(0, 30) });
          }}
          testId="fluency-done"
        />
      </div>
    </div>
  );
}

/* --------------------------------- hearing ---------------------------------- */

function TonesView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [played, setPlayed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    return () => timersRef.current.forEach(clearTimeout);
  }, [locale, round, speak]);

  const play = () => {
    playTone(round.firstHz, 600, 0.35);
    timersRef.current.push(setTimeout(() => playTone(round.secondHz, 600, 0.35), 1200));
    timersRef.current.push(
      setTimeout(() => {
        startRef.current = now();
      }, 1900),
    );
    setPlayed(true);
  };

  const options: ChoiceRound['options'] = round.options.map((text: Localized) => ({ label: text }));

  return (
    <div data-testid="round" data-kind="tones">
      <p style={{ fontSize: 26, fontWeight: 700 }}>{round.prompt[locale]}</p>
      <BigButton
        label={tr('playSound')}
        icon={<span aria-hidden="true">🔊</span>}
        onClick={play}
        fullWidth
        testId="tones-play"
        style={{ marginTop: 8 }}
      />
      {played ? (
        <OptionButtons
          options={options}
          testIdPrefix="tone-option"
          onPick={(index) => {
            if (!spend()) return;
            onResult({
              correct: index === round.correctIndex,
              reactionMs: Math.round(now() - startRef.current),
              extra: { gapSemitones: round.gapSemitones },
            });
          }}
        />
      ) : (
        <p className="s15-muted" style={{ fontSize: 22, marginTop: 12 }}>
          🎧 {tr('playSound')}
        </p>
      )}
    </div>
  );
}

function SoundPatternView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [targetPlayed, setTargetPlayed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.promptInstruction[locale], round.prompt[locale]));
  }, [locale, round, speak]);

  const playPattern = (option: number[]) => {
    playNotes(
      option.map((index) => round.scale[index] as number),
      420,
      180,
      0.35,
    );
  };

  return (
    <div data-testid="round" data-kind="sound-pattern">
      <p style={{ fontSize: 24, fontWeight: 700 }}>{round.promptInstruction[locale]}</p>
      <BigButton
        label={tr('playSound')}
        icon={<span aria-hidden="true">🔊</span>}
        onClick={() => {
          playPattern(round.pattern);
          startRef.current = now();
          setTargetPlayed(true);
        }}
        fullWidth
        testId="pattern-target"
        style={{ margin: '8px 0 16px' }}
      />
      {targetPlayed ? (
        <>
          <p style={{ fontSize: 22, fontWeight: 700 }}>{round.prompt[locale]}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {round.options.map((option: number[], index: number) => (
              <Card key={index} style={{ padding: 12 }}>
                <div className="s15-row" style={{ justifyContent: 'space-between' }}>
                  <BigButton
                    label={`${tr('play')} ${index + 1}`}
                    variant="secondary"
                    icon={<span aria-hidden="true">🔊</span>}
                    onClick={() => playPattern(option)}
                    testId={`pattern-play-${index}`}
                  />
                  <BigButton
                    label={tr('chooseThis')}
                    onClick={() => {
                      if (!spend()) return;
                      onResult({
                        correct: index === round.correctIndex,
                        reactionMs: Math.round(now() - startRef.current),
                      });
                    }}
                    testId={`pattern-choose-${index}`}
                  />
                </div>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <p className="s15-muted" style={{ fontSize: 22 }}>
          🎧 {tr('playSound')}
        </p>
      )}
    </div>
  );
}

/* ------------------------------ listen and answer --------------------------- */

function ListenAnswerView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [value, setValue] = useState('');
  const [played, setPlayed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    // Play the spoken question as soon as it appears, then let the player replay it.
    speak(round.spoken[locale]);
    setPlayed(true);
    startRef.current = now();
  }, [locale, round, speak]);

  const playQuestion = () => {
    speak(round.spoken[locale]);
    setPlayed(true);
    startRef.current = now();
  };

  const press = useCallback((digit: string) => {
    setValue((v) => {
      if (v.length >= 2) return v;
      if (v === '' || v === '0') return digit;
      return v + digit;
    });
  }, []);

  const check = useCallback(() => {
    if (value === '') return;
    if (!spend()) return;
    onResult({
      correct: Number(value) === round.answer,
      reactionMs: Math.round(now() - startRef.current),
      extra: { answer: round.answer, given: Number(value), listened: true },
    });
  }, [onResult, round.answer, spend, value]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === 'Backspace') setValue((v) => v.slice(0, -1));
      else if (e.key === 'Enter' && value !== '') check();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [check, press, value]);

  const keyStyle = { minHeight: 68, fontSize: 30, padding: '8px 4px' };
  const pad = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div data-testid="round" data-kind="listen-answer">
      <p style={{ fontSize: 26, fontWeight: 700 }}>{round.prompt[locale]}</p>
      <BigButton
        label={round.playLabel[locale]}
        icon={<span aria-hidden="true">🔊</span>}
        onClick={playQuestion}
        fullWidth
        testId="listen-play"
        style={{ marginTop: 8 }}
      />
      {played ? (
        <div style={{ marginTop: 14 }}>
          <div
            data-testid="listen-entry"
            aria-live="polite"
            style={{
              minHeight: 76,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 46,
              fontWeight: 900,
              color: colors.teal,
              background: colors.surface,
              border: `${layout.borderWidth}px solid ${colors.border}`,
              borderRadius: layout.radius,
              marginBottom: 12,
              padding: '4px 12px',
            }}
          >
            {value === '' ? (
              <span style={{ color: colors.inkSoft, fontSize: 26 }}>{tr('typeAnswer')}</span>
            ) : (
              value
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {pad.map((digit) => (
              <BigButton
                key={digit}
                label={digit}
                variant="secondary"
                onClick={() => press(digit)}
                testId={`listen-num-${digit}`}
                style={keyStyle}
              />
            ))}
            <BigButton
              label={tr('numbersClear')}
              variant="secondary"
              onClick={() => setValue('')}
              testId="listen-clear"
              style={{ ...keyStyle, fontSize: 22 }}
            />
            <BigButton
              label="0"
              variant="secondary"
              onClick={() => press('0')}
              testId="listen-num-0"
              style={keyStyle}
            />
            <BigButton
              label={tr('numbersCheck')}
              onClick={check}
              disabled={value === ''}
              testId="listen-check"
              style={{ ...keyStyle, fontSize: 22 }}
            />
          </div>
        </div>
      ) : (
        <p className="s15-muted" style={{ fontSize: 22, marginTop: 12 }}>
          🎧 {round.playLabel[locale]}
        </p>
      )}
    </div>
  );
}

/* --------------------------------- typed number ----------------------------- */

function NumberView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [value, setValue] = useState('');
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.prompt[locale], round.display ?? ''));
  }, [locale, round, speak]);

  const press = useCallback((digit: string) => {
    setValue((v) => {
      if (v.length >= 7) return v;
      if (v === '' || v === '0') return digit;
      return v + digit;
    });
  }, []);

  const check = useCallback(() => {
    if (value === '') return;
    if (!spend()) return;
    onResult({
      correct: Number(value) === round.answer,
      reactionMs: Math.round(now() - startRef.current),
      extra: { answer: round.answer, given: Number(value) },
    });
  }, [onResult, round.answer, spend, value]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === 'Backspace') setValue((v) => v.slice(0, -1));
      else if (e.key === 'Enter' && value !== '') {
        // Use the latest value from the setter so a fast key press is not lost.
        setValue((v) => {
          if (v !== '' && !spend()) {
            onResult({
              correct: Number(v) === round.answer,
              reactionMs: Math.round(now() - startRef.current),
              extra: { answer: round.answer, given: Number(v) },
            });
          }
          return v;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onResult, press, round.answer, spend, value]);

  const keyStyle = { minHeight: 68, fontSize: 30, padding: '8px 4px' };
  const pad = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div data-testid="round" data-kind="number">
      <div style={{ fontSize: 28, fontWeight: 800, textAlign: 'center', marginBottom: 8 }}>
        {round.prompt[locale]}
      </div>
      {round.display ? (
        <div
          style={{
            textAlign: 'center',
            fontSize: 52,
            fontWeight: 900,
            color: colors.teal,
            marginBottom: 12,
          }}
        >
          {round.display}
        </div>
      ) : null}
      <div
        data-testid="number-entry"
        aria-live="polite"
        style={{
          minHeight: 76,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 46,
          fontWeight: 900,
          color: colors.teal,
          background: colors.surface,
          border: `${layout.borderWidth}px solid ${colors.border}`,
          borderRadius: layout.radius,
          marginBottom: 12,
          padding: '4px 12px',
        }}
      >
        {value === '' ? <span style={{ color: colors.inkSoft, fontSize: 26 }}>{tr('typeAnswer')}</span> : value}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {pad.map((digit) => (
          <BigButton
            key={digit}
            label={digit}
            variant="secondary"
            onClick={() => press(digit)}
            testId={`num-${digit}`}
            style={keyStyle}
          />
        ))}
        <BigButton
          label={tr('numbersClear')}
          variant="secondary"
          onClick={() => setValue('')}
          testId="num-clear"
          style={{ ...keyStyle, fontSize: 22 }}
        />
        <BigButton label="0" variant="secondary" onClick={() => press('0')} testId="num-0" style={keyStyle} />
        <BigButton label={tr('numbersCheck')} onClick={check} disabled={value === ''} testId="num-check" style={{ ...keyStyle, fontSize: 22 }} />
      </div>
    </div>
  );
}

/* ------------------------------- light the tiles ---------------------------- */

function TilesView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [phase, setPhase] = useState<'watch' | 'repeat'>('watch');
  const [replayKey, setReplayKey] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const startRef = useRef(now());
  const spend = useDone();
  const stepMs = round.playMs + round.gapMs;
  const total = (round.size as number) * (round.size as number);

  useEffect(() => {
    if (phase !== 'watch') return undefined;
    setActive(null);
    setProgress(0);
    speak(round.watchPrompt[locale]);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    (round.sequence as number[]).forEach((cell, i) => {
      timers.push(
        setTimeout(() => {
          setActive(cell);
          playTone(520 + cell * 24, round.playMs, 0.4);
        }, i * stepMs),
      );
      timers.push(
        setTimeout(() => {
          setActive((current) => (current === cell ? null : current));
        }, i * stepMs + round.playMs),
      );
    });
    timers.push(
      setTimeout(() => {
        setPhase('repeat');
      }, (round.sequence as number[]).length * stepMs + 300),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, replayKey, locale, round, speak, stepMs]);

  useEffect(() => {
    if (phase === 'repeat') {
      startRef.current = now();
      speak(round.prompt[locale]);
    }
  }, [phase, locale, round, speak]);

  const tap = (cell: number) => {
    if (phase !== 'repeat') return;
    playTone(520 + cell * 24, 240, 0.4);
    const seq = round.sequence as number[];
    if (cell !== seq[progress]) {
      if (spend()) {
        onResult({
          correct: false,
          reactionMs: Math.round(now() - startRef.current),
          extra: { span: seq.length, at: progress },
        });
      }
      return;
    }
    const next = progress + 1;
    setProgress(next);
    if (next >= seq.length && spend()) {
      onResult({
        correct: true,
        reactionMs: Math.round(now() - startRef.current),
        extra: { span: seq.length },
      });
    }
  };

  return (
    <div data-testid="round" data-kind="tiles" data-phase={phase}>
      <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>
        {phase === 'watch' ? round.watchPrompt[locale] : round.prompt[locale]}
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${round.size}, minmax(0, 1fr))`,
          gap: 8,
          maxWidth: 430,
          margin: '0 auto 12px',
        }}
      >
        {Array.from({ length: total }, (_, cell) => {
          const isActive = active === cell;
          const done = phase === 'repeat' && (round.sequence as number[]).slice(0, progress).includes(cell);
          return (
            <button
              key={cell}
              type="button"
              onClick={() => tap(cell)}
              disabled={phase !== 'repeat'}
              aria-label={`Tile ${cell + 1}`}
              data-testid={`tile-${cell}`}
              style={{
                aspectRatio: '1 / 1',
                minHeight: 72,
                borderRadius: 16,
                border: `${layout.borderWidth}px solid ${isActive ? colors.teal : colors.border}`,
                background: isActive ? '#F3C15B' : done ? colors.tealSoft : colors.surface,
                transform: isActive ? 'scale(1.06)' : 'scale(1)',
                transition: 'transform 150ms ease, background 150ms ease',
                cursor: phase === 'repeat' ? 'pointer' : 'default',
              }}
            />
          );
        })}
      </div>
      {phase === 'repeat' ? (
        <>
          <p style={{ textAlign: 'center', fontSize: 22 }} className="s15-muted">
            {(round.sequence as number[]).map((_, i) => (i < progress ? '●' : '○')).join(' ')}
          </p>
          <div style={{ textAlign: 'center' }}>
            <button
              type="button"
              className="s15-skip"
              data-testid="tiles-replay"
              onClick={() => {
                setPhase('watch');
                setReplayKey((k) => k + 1);
              }}
            >
              🔁 {tr('watchAgain')}
            </button>
          </div>
        </>
      ) : (
        <p style={{ textAlign: 'center', fontSize: 22 }} className="s15-muted">
          …
        </p>
      )}
    </div>
  );
}

/* ------------------------------- find the picture --------------------------- */

function FindView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  return (
    <div data-testid="round" data-kind="find" data-rule={round.rule}>
      <p style={{ fontSize: 28, fontWeight: 800, marginBottom: 10 }}>{round.prompt[locale]}</p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${round.columns}, minmax(0, 1fr))`,
          gap: 10,
        }}
      >
        {(round.items as Array<{ emoji: string; label: Localized }>).map((item, index) => (
          <button
            key={index}
            type="button"
            data-testid={`find-${index}`}
            aria-label={item.label[locale]}
            onClick={() => {
              if (!spend()) return;
              onResult({
                correct: index === round.correctIndex,
                reactionMs: Math.round(now() - startRef.current),
                extra: { rule: round.rule, tapped: item.label.en },
              });
            }}
            style={{
              minHeight: 108,
              minWidth: 0,
              padding: 8,
              borderRadius: layout.radius,
              border: `${layout.borderWidth}px solid ${colors.border}`,
              background: colors.surface,
              color: colors.ink,
              cursor: 'pointer',
              fontSize: round.columns > 2 ? 18 : 20,
              fontWeight: 700,
            }}
          >
            <span aria-hidden="true" style={{ fontSize: 48, display: 'block', lineHeight: 1.1 }}>
              {item.emoji}
            </span>
            <span style={{ display: 'block', overflowWrap: 'anywhere', lineHeight: 1.2 }}>
              {item.label[locale]}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------- word jumble ------------------------------- */

function JumbleView({ round, onResult }: ViewProps) {
  const { locale, speak } = useRoundCtx();
  const [built, setBuilt] = useState<number[]>([]);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);
  const letters = round.letters as string[];

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.prompt[locale], round.hint[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const tapLetter = (index: number) => {
    if (built.includes(index)) return;
    const next = [...built, index];
    setBuilt(next);
    if (next.length < letters.length) return;
    if (!spend()) return;
    const made = next.map((i) => letters[i]).join('');
    onResult({
      correct: made === round.word,
      reactionMs: Math.round(now() - startRef.current),
      extra: { made, word: round.word },
    });
  };

  return (
    <div data-testid="round" data-kind="jumble">
      <div style={{ textAlign: 'center', fontSize: 76, lineHeight: 1.1 }} aria-hidden="true">
        {round.emoji}
      </div>
      <p style={{ fontSize: 24, textAlign: 'center', fontWeight: 700, marginBottom: 4 }}>
        {round.prompt[locale]}
      </p>
      <p style={{ fontSize: 22, textAlign: 'center' }}>{round.hint[locale]}</p>
      <div
        className="s15-row"
        style={{ justifyContent: 'center', gap: 8, margin: '8px 0 14px' }}
        aria-label={round.prompt[locale]}
      >
        {letters.map((_, i) => {
          // Six-letter words use narrower slots so all letters stay on one row on a phone.
          const slotWidth = letters.length >= 6 ? 40 : letters.length === 5 ? 47 : 52;
          return (
            <span
              key={i}
              style={{
                width: slotWidth,
                height: 62,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: letters.length >= 6 ? 28 : 32,
                fontWeight: 900,
                color: colors.teal,
                border: `2px solid ${colors.teal}`,
                background: colors.bg,
                borderRadius: 10,
              }}
            >
              {built[i] === undefined ? '' : letters[built[i] as number]}
            </span>
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {letters.map((letter, index) => {
          const used = built.includes(index);
          return (
            <button
              key={index}
              type="button"
              disabled={used}
              data-testid={`jumble-letter-${index}`}
              onClick={() => tapLetter(index)}
              style={{
                width: 74,
                height: 74,
                fontSize: 34,
                fontWeight: 900,
                borderRadius: 16,
                border: `${layout.borderWidth}px solid ${colors.border}`,
                background: used ? colors.tealSoft : colors.surface,
                color: used ? colors.inkSoft : colors.ink,
                cursor: used ? 'default' : 'pointer',
                opacity: used ? 0.4 : 1,
              }}
            >
              {letter}
            </button>
          );
        })}
      </div>
      <div style={{ textAlign: 'center', marginTop: 10 }}>
        <button
          type="button"
          className="s15-skip"
          onClick={() => setBuilt((b) => b.slice(0, -1))}
          disabled={built.length === 0}
          data-testid="jumble-erase"
        >
          ⌫ {round.eraseLabel[locale]}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ camera rounds ------------------------------- */

const POSE_ICON: Record<string, string> = {
  open: '✋',
  fist: '✊',
  pinch: '🤏',
  point: '☝️',
  peace: '✌️',
};

/** Camera rounds show two buttons after a camera error, and a small skip link otherwise. */
function CameraFooter({
  failed,
  doneLabel,
  doneTestId,
  onDone,
  skipLabel,
  skipTestId,
  onSkip,
}: {
  failed: boolean;
  doneLabel: string;
  doneTestId: string;
  onDone: () => void;
  skipLabel: string;
  skipTestId: string;
  onSkip: () => void;
}) {
  if (failed) {
    return (
      <div className="s15-grid-2" style={{ marginTop: 8 }}>
        <BigButton label={doneLabel} onClick={onDone} fullWidth testId={doneTestId} />
        <BigButton label={skipLabel} variant="secondary" onClick={onSkip} fullWidth testId={skipTestId} />
      </div>
    );
  }
  return (
    <div style={{ textAlign: 'center', marginTop: 8 }}>
      <button type="button" className="s15-skip" onClick={onSkip} data-testid={skipTestId}>
        {skipLabel}
      </button>
    </div>
  );
}

function CameraView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.instruction[locale], round.poseLabel[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="camera" data-pose={round.pose}>
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', fontSize: 96, lineHeight: 1.05 }} aria-hidden="true">
        {POSE_ICON[round.pose] ?? '✋'}
      </div>
      <div style={{ textAlign: 'center', fontSize: 28, fontWeight: 800, marginBottom: 10 }}>
        {round.poseLabel[locale]}
      </div>
      <CameraReferee
        mode="pose"
        pose={round.pose}
        holdS={round.holdS}
        onPoseDone={() => finish(true, { via: 'camera', pose: round.pose })}
        onError={() => setCameraFailed(true)}
      />
      <p className="s15-muted" style={{ fontSize: 18, textAlign: 'center', marginTop: 4 }}>
        {tr('cameraOn')}
      </p>
      <CameraFooter
        failed={cameraFailed}
        doneLabel={round.doneLabel[locale]}
        doneTestId="camera-done"
        onDone={() => finish(true, { via: 'self-report', pose: round.pose })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="camera-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

function SwitchView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const [step, setStep] = useState(0);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);
  const steps = round.steps as Array<{ a: string; b: string }>;
  const current = steps[Math.min(step, steps.length - 1)]!;

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.instruction[locale], round.prompt[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="switch">
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center', marginBottom: 6 }}>
        {round.prompt[locale]}
      </p>
      <p style={{ fontSize: 22, textAlign: 'center', marginBottom: 8 }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', marginBottom: 10 }}>
        <span data-testid="switch-step" style={{ fontSize: 22, fontWeight: 700, color: colors.inkSoft }}>
          {step + 1} / {steps.length}
        </span>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 28 }}>
          <div>
            <div style={{ fontSize: 76, lineHeight: 1.05 }} aria-hidden="true">
              {POSE_ICON[current.a] ?? '✋'}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{tr('leftHand')}</div>
          </div>
          <div>
            <div style={{ fontSize: 76, lineHeight: 1.05 }} aria-hidden="true">
              {POSE_ICON[current.b] ?? '✋'}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{tr('rightHand')}</div>
          </div>
        </div>
      </div>
      <CameraReferee
        mode="switch"
        steps={round.steps}
        holdS={round.holdS}
        onStepChange={setStep}
        onPoseDone={() => finish(true, { via: 'camera', steps: steps.length })}
        onError={() => setCameraFailed(true)}
      />
      <CameraFooter
        failed={cameraFailed}
        doneLabel={tr('iDidIt')}
        doneTestId="switch-done"
        onDone={() => finish(true, { via: 'self-report' })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="switch-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

function ArmView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.instruction[locale], round.prompt[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="arm">
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <p style={{ fontSize: 22, textAlign: 'center', marginBottom: 8 }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', fontSize: 70, lineHeight: 1.05, marginBottom: 8 }} aria-hidden="true">
        🖐️ ⬆️ ⬇️
      </div>
      <div style={{ textAlign: 'center', fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
        {round.reps} ×
      </div>
      <CameraReferee
        mode="arm"
        reps={round.reps}
        onPoseDone={() => finish(true, { via: 'camera', reps: round.reps })}
        onError={() => setCameraFailed(true)}
      />
      <CameraFooter
        failed={cameraFailed}
        doneLabel={tr('iDidIt')}
        doneTestId="arm-done"
        onDone={() => finish(true, { via: 'self-report', reps: round.reps })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="arm-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

function FingersView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(`${round.question[locale]} ${round.prompt[locale]}`);
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="fingers">
      <div style={{ fontSize: 30, fontWeight: 800, textAlign: 'center', marginBottom: 6 }}>
        {round.question[locale]}
      </div>
      <p style={{ fontSize: 22, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <CameraReferee
        mode="count"
        holdS={round.holdS}
        onCount={(count) => finish(count === round.answer, { via: 'camera', shown: count })}
        onError={() => setCameraFailed(true)}
      />
      {cameraFailed ? (
        <>
          <p className="s15-muted" style={{ fontSize: 20, marginTop: 8 }}>
            {tr('tapTheAnswer')}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}>
            {Array.from({ length: 11 }, (_, n) => n).map((n) => (
              <BigButton
                key={n}
                label={String(n)}
                variant="secondary"
                onClick={() => finish(n === round.answer, { via: 'touch', shown: n })}
                testId={`finger-${n}`}
                style={{ padding: '8px 2px', minWidth: 0 }}
              />
            ))}
          </div>
        </>
      ) : (
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <button
            type="button"
            className="s15-skip"
            onClick={() => finish(false, { skipped: true })}
            data-testid="fingers-skip"
          >
            {tr('skip')}
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- trace a shape ------------------------------ */

const SHAPE_ICON: Record<string, string> = {
  circle: '⭕',
  square: '🟦',
  triangle: '🔺',
  diamond: '🔷',
};

function TraceView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.instruction[locale], round.shapeLabel[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="trace" data-shape={round.shape}>
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <p style={{ fontSize: 22, textAlign: 'center', marginBottom: 6 }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', fontSize: 30, fontWeight: 800, marginBottom: 8 }}>
        <span aria-hidden="true">{SHAPE_ICON[round.shape] ?? '✏️'}</span> {round.shapeLabel[locale]}
      </div>
      <CameraReferee
        mode="trace"
        trace={round.points}
        traceClosed={round.closed}
        traceTolerance={round.tolerance}
        onPoseDone={() => finish(true, { via: 'camera', shape: round.shape })}
        onError={() => setCameraFailed(true)}
      />
      <CameraFooter
        failed={cameraFailed}
        doneLabel={tr('iDidIt')}
        doneTestId="trace-done"
        onDone={() => finish(true, { via: 'self-report', shape: round.shape })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="trace-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

/* ------------------------------- thumb touches ------------------------------ */

function ThumbView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.prompt[locale], round.instruction[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="thumb">
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <p style={{ fontSize: 22, textAlign: 'center', marginBottom: 8 }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', fontSize: 48, lineHeight: 1.1, marginBottom: 8 }} aria-hidden="true">
        🤏 ✋
      </div>
      <CameraReferee
        mode="thumb"
        targets={round.targets}
        onPoseDone={() => finish(true, { via: 'camera' })}
        onError={() => setCameraFailed(true)}
      />
      <CameraFooter
        failed={cameraFailed}
        doneLabel={tr('iDidIt')}
        doneTestId="thumb-done"
        onDone={() => finish(true, { via: 'self-report' })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="thumb-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

/* -------------------------------- sit to stand ------------------------------- */

function StandView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [cameraFailed, setCameraFailed] = useState(false);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(joinSpeech(round.prompt[locale], round.instruction[locale]));
    startRef.current = now();
  }, [locale, round, speak]);

  const finish = (correct: boolean, extra: Record<string, unknown>) => {
    if (!spend()) return;
    onResult({ correct, reactionMs: Math.round(now() - startRef.current), extra });
  };

  return (
    <div data-testid="round" data-kind="stand">
      <p style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{round.prompt[locale]}</p>
      <p style={{ fontSize: 22, textAlign: 'center', marginBottom: 8 }}>{round.instruction[locale]}</p>
      <div style={{ textAlign: 'center', fontSize: 54, lineHeight: 1.1, marginBottom: 6 }} aria-hidden="true">
        🪑 ⬆️ 🧍 ⬇️
      </div>
      <div style={{ textAlign: 'center', fontSize: 24, fontWeight: 800, marginBottom: 8 }}>{round.reps} ×</div>
      <CameraReferee
        mode="stand"
        reps={round.reps}
        onPoseDone={() => finish(true, { via: 'camera', reps: round.reps })}
        onError={() => setCameraFailed(true)}
      />
      <CameraFooter
        failed={cameraFailed}
        doneLabel={tr('iDidIt')}
        doneTestId="stand-done"
        onDone={() => finish(true, { via: 'self-report', reps: round.reps })}
        skipLabel={round.skipLabel[locale]}
        skipTestId="stand-skip"
        onSkip={() => finish(false, { skipped: true })}
      />
    </div>
  );
}

/* --------------------------------- tap in order ----------------------------- */

function OrderView({ round, onResult }: ViewProps) {
  const { locale, tr, speak } = useRoundCtx();
  const [next, setNext] = useState(1);
  const startRef = useRef(now());
  const spend = useDone();
  const spokeRef = useRef(false);

  useEffect(() => {
    if (spokeRef.current) return;
    spokeRef.current = true;
    speak(round.prompt[locale]);
    startRef.current = now();
  }, [locale, round, speak]);

  const tap = (value: number) => {
    if (value <= 0) return;
    if (value !== next) {
      if (spend()) {
        onResult({
          correct: false,
          reactionMs: Math.round(now() - startRef.current),
          extra: { count: round.count, at: next, tapped: value },
        });
      }
      return;
    }
    if (next >= round.count) {
      if (spend()) {
        onResult({
          correct: true,
          reactionMs: Math.round(now() - startRef.current),
          extra: { count: round.count },
        });
      }
      return;
    }
    setNext(next + 1);
  };

  return (
    <div data-testid="round" data-kind="order">
      <p style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>{round.prompt[locale]}</p>
      <p
        data-testid="order-next"
        style={{ fontSize: 26, fontWeight: 800, color: colors.teal, marginBottom: 10 }}
      >
        {tr('tapNext', { n: next })}
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${round.size}, minmax(0, 1fr))`,
          gap: 12,
          maxWidth: round.size === 2 ? 340 : 460,
          margin: '0 auto',
        }}
      >
        {round.cells.map((value: number, index: number) => (
          <button
            key={index}
            type="button"
            data-testid={`order-cell-${index}`}
            disabled={value <= 0}
            aria-label={value > 0 ? `Number ${value}` : 'Empty'}
            onClick={() => tap(value)}
            style={{
              aspectRatio: '1 / 1',
              minHeight: 76,
              borderRadius: layout.radius,
              border: `${layout.borderWidth}px solid ${value > 0 ? colors.border : 'transparent'}`,
              background: value > 0 ? colors.surface : 'transparent',
              color: colors.teal,
              fontSize: round.size === 2 ? 64 : 50,
              fontWeight: 800,
              cursor: value > 0 ? 'pointer' : 'default',
            }}
          >
            {value > 0 ? value : ''}
          </button>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------- root view -------------------------------- */

export function RoundView({
  game,
  round,
  trial,
  onResult,
}: {
  game: GameDefinition<any>;
  round: any;
  trial: number;
  onResult: (result: RoundResult) => void;
}) {
  const props: ViewProps = { round, trial, onResult };
  switch (round?.kind) {
    case 'choice':
      return <ChoiceView {...props} />;
    case 'order':
      return <OrderView {...props} />;
    case 'target':
      return <TargetView {...props} />;
    case 'multi-select':
      return <MultiSelectView {...props} />;
    case 'board':
      return <BoardView {...props} />;
    case 'sequence':
      return <SequenceView {...props} />;
    case 'stroop':
      return <StroopView {...props} />;
    case 'rule':
      return <RuleView {...props} />;
    case 'grid':
      return <GridView {...props} />;
    case 'route':
      return <RouteView {...props} />;
    case 'voice':
      return <VoiceView {...props} />;
    case 'chain':
      return <ChainView {...props} />;
    case 'fluency':
      return <FluencyView {...props} />;
    case 'tones':
      return <TonesView {...props} />;
    case 'sound-pattern':
      return <SoundPatternView {...props} />;
    case 'listen-answer':
      return <ListenAnswerView {...props} />;
    case 'camera':
      return <CameraView {...props} />;
    case 'fingers':
      return <FingersView {...props} />;
    case 'number':
      return <NumberView {...props} />;
    case 'tiles':
      return <TilesView {...props} />;
    case 'find':
      return <FindView {...props} />;
    case 'jumble':
      return <JumbleView {...props} />;
    case 'switch':
      return <SwitchView {...props} />;
    case 'arm':
      return <ArmView {...props} />;
    case 'trace':
      return <TraceView {...props} />;
    case 'thumb':
      return <ThumbView {...props} />;
    case 'stand':
      return <StandView {...props} />;
    default:
      return (
        <Card>
          <p>{game.title.en}</p>
          <BigButton label="Continue" onClick={() => onResult({ correct: false, extra: { skipped: true } })} />
        </Card>
      );
  }
}
