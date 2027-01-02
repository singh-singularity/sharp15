'use client';

import { useState } from 'react';
import {
  BigButton,
  Card,
  LanguageToggle,
  SpokenText,
  colors,
  layout,
  t,
  typography,
  type KnownAnchor,
  type Locale,
  type StringKey,
} from '@sharp15/ui/web';
import type { Gender, RoutineAnchor, UserProfile } from '@sharp15/core';
import { DEFAULT_PROFILE } from '@/lib/store';
import { withBasePath } from '@/lib/basePath';
import { useApp } from './AppContext';

const TOTAL_STEPS = 7;

const ANCHOR_CHOICES: ReadonlyArray<KnownAnchor> = [
  'chai',
  'breakfast',
  'walk',
  'lunch',
  'tea',
  'prayer',
  'paper',
];

const GENDERS: ReadonlyArray<{ value: Gender; key: StringKey }> = [
  { value: 'woman', key: 'genderWoman' },
  { value: 'man', key: 'genderMan' },
  { value: 'other', key: 'genderOther' },
];

export function Onboarding() {
  const { locale, speak, claimName } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [lang, setLang] = useState<Locale>(locale);
  const [scale, setScale] = useState(1);
  const [camera, setCamera] = useState(true);
  const [voice, setVoice] = useState(true);
  const [anchor, setAnchor] = useState<RoutineAnchor | null>(null);
  const [anchorText, setAnchorText] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [ageError, setAgeError] = useState(false);

  // The new profile is not saved yet, so onboarding uses the chosen language
  // straight away. Choosing Hindi on the language screen changes every text.
  const tr = (key: StringKey, vars?: Record<string, string | number>) => t(lang, key, vars);
  const chooseLang = (next: Locale) => {
    setLang(next);
    const text = next === 'hi' ? 'हिंदी चुन ली गई है।' : 'English is selected.';
    speak(text, { locale: next });
  };

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    const cleanName = name.trim() || (lang === 'hi' ? 'दोस्त' : 'Friend');
    const ownWords = anchorText.trim();
    const chosenAnchor =
      anchor === 'custom' ? (ownWords ? 'custom' : undefined) : (anchor ?? undefined);
    const ageNumber = Number(age.trim());
    const profile: UserProfile = {
      ...DEFAULT_PROFILE,
      name: cleanName,
      locale: lang,
      textScale: scale,
      cameraConsent: camera,
      voiceConsent: voice,
      onboarded: true,
      createdAt: new Date().toISOString(),
      routineAnchor: chosenAnchor,
      routineAnchorText: chosenAnchor === 'custom' ? ownWords : undefined,
      ...(Number.isInteger(ageNumber) && ageNumber >= 18 && ageNumber <= 110
        ? { age: ageNumber }
        : {}),
      ...(gender ? { gender } : {}),
    };
    // The name is the key in the Sheet. Age is the second check: same name with
    // another age is another person, so we ask for a fuller name.
    const result = await claimName(cleanName, profile);
    if (result === 'collision') {
      setBusy(false);
      setNameError(true);
      setStep(0);
    }
  };

  const validAge = () => {
    const n = Number(age.trim());
    return Number.isInteger(n) && n >= 18 && n <= 110;
  };

  const goNext = () => {
    if (step === 1 && !validAge()) {
      setAgeError(true);
      return;
    }
    setAgeError(false);
    setNameError(false);
    setStep(step + 1);
  };

  const titles: StringKey[] = [
    'welcomeTitle',
    'aboutYouTitle',
    'anchorQuestion',
    'languageQuestion',
    'textSizeQuestion',
    'cameraTitle',
    'voiceTitle',
  ];
  const bodies: StringKey[] = [
    'welcomeBody',
    'aboutYouBody',
    'anchorBody',
    'languageQuestion',
    'textSizeQuestion',
    'cameraBody',
    'voiceBody',
  ];
  const title = tr(titles[step] ?? 'welcomeTitle');
  const body = tr(bodies[step] ?? 'welcomeBody');

  const sizes: Array<{ value: number; key: StringKey; sample: number }> = [
    { value: 1, key: 'textSizeNormal', sample: 22 },
    { value: 1.25, key: 'textSizeLarge', sample: 28 },
    { value: 1.5, key: 'textSizeHuge', sample: 34 },
  ];

  const pillStyle = (active: boolean) => ({
    minHeight: layout.minButtonHeight,
    padding: '12px 20px',
    borderRadius: layout.radius,
    border: `${layout.borderWidth}px solid ${active ? colors.teal : colors.border}`,
    background: active ? colors.tealSoft : colors.surface,
    color: active ? colors.teal : colors.ink,
    cursor: 'pointer',
    fontFamily: typography.fontFamily,
    fontSize: 22,
    fontWeight: 700,
  });

  return (
    <Card testId="onboarding" style={{ maxWidth: 640, margin: '24px auto' }}>
      <div
        className="s15-row"
        style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}
      >
        <span className="s15-chip">{tr('stepOf', { n: step + 1, total: TOTAL_STEPS })}</span>
        <LanguageToggle
          locale={lang}
          onChange={chooseLang}
          labels={{ en: 'English', hi: 'हिंदी' }}
          groupLabel={tr('languageQuestion')}
        />
      </div>
      <div className="gj-brand" style={{ marginBottom: 10 }}>
        <span className="gj-logo" aria-hidden="true">
          🔥
        </span>
        <span style={{ fontSize: 30, fontWeight: 800, color: colors.teal }}>Gerijoy</span>
      </div>
      <div className="s15-onboard-progress" aria-hidden="true">
        {Array.from({ length: TOTAL_STEPS }, (_, i) => (
          <span key={i} className={i <= step ? 'is-on' : ''} />
        ))}
      </div>

      <h1 style={{ fontSize: 34, color: colors.ink }}>{title}</h1>
      <SpokenText text={body} onSpeak={(text) => speak(text, { locale: lang })} speakLabel={tr('readAloud')} size="base" />

      <div style={{ marginTop: layout.spacing.lg, marginBottom: layout.spacing.lg }}>
        {step === 0 ? (
          <div>
            <label htmlFor="s15-name" style={{ display: 'block', fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
              {tr('whatsYourName')}
            </label>
            <input
              id="s15-name"
              data-testid="name-input"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(false);
              }}
              placeholder={tr('namePlaceholder')}
              autoComplete="given-name"
              maxLength={40}
              aria-describedby={nameError ? 's15-name-error' : undefined}
              style={{ fontSize: 24 }}
            />
            {nameError ? (
              <p
                id="s15-name-error"
                role="alert"
                data-testid="name-taken"
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: colors.coral,
                  marginTop: 10,
                  marginBottom: 0,
                }}
              >
                {tr('nameTakenHelp')}
              </p>
            ) : null}
            <p className="s15-muted" style={{ fontSize: 20, marginTop: 10, marginBottom: 0 }}>
              {tr('nameHint')}
            </p>
          </div>
        ) : null}

        {step === 1 ? (
          <div>
            <label htmlFor="s15-age" style={{ display: 'block', fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
              {tr('ageQuestion')}
            </label>
            <input
              id="s15-age"
              data-testid="age-input"
              value={age}
              onChange={(e) => {
                setAge(e.target.value.replace(/[^0-9]/g, '').slice(0, 3));
                setAgeError(false);
              }}
              placeholder={tr('agePlaceholder')}
              inputMode="numeric"
              autoComplete="off"
              style={{ fontSize: 24 }}
            />
            {ageError ? (
              <p
                role="alert"
                data-testid="age-error"
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: colors.coral,
                  marginTop: 10,
                  marginBottom: 0,
                }}
              >
                {tr('ageNeed')}
              </p>
            ) : null}
            <p style={{ fontSize: 22, fontWeight: 700, marginTop: 18, marginBottom: 8 }}>
              {tr('genderQuestion')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {GENDERS.map((choice) => {
                const active = gender === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => setGender(active ? null : choice.value)}
                    aria-pressed={active}
                    data-testid={`gender-${choice.value}`}
                    style={pillStyle(active)}
                  >
                    {active ? '✓ ' : ''}
                    {tr(choice.key)}
                  </button>
                );
              })}
            </div>
            <p className="s15-muted" style={{ fontSize: 20, marginTop: 12, marginBottom: 0 }}>
              {tr('aboutYouHint')}
            </p>
          </div>
        ) : null}

        {step === 2 ? (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {ANCHOR_CHOICES.map((choice) => {
                const active = anchor === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setAnchor(active ? null : choice)}
                    aria-pressed={active}
                    data-testid={`anchor-${choice}`}
                    style={pillStyle(active)}
                  >
                    {active ? '✓ ' : ''}
                    {tr(`anchor_${choice}` as StringKey)}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                onClick={() => setAnchor(anchor === 'custom' ? null : 'custom')}
                aria-pressed={anchor === 'custom'}
                data-testid="anchor-custom"
                style={pillStyle(anchor === 'custom')}
              >
                {anchor === 'custom' ? '✓ ' : ''}
                ✏️ {tr('anchorCustom')}
              </button>
            </div>
            {anchor === 'custom' ? (
              <input
                id="s15-anchor"
                data-testid="anchor-input"
                aria-label={tr('anchorCustom')}
                value={anchorText}
                onChange={(e) => setAnchorText(e.target.value)}
                placeholder={tr('anchorCustomPlaceholder')}
                maxLength={40}
                style={{ fontSize: 24, marginTop: 12 }}
              />
            ) : null}
            <p className="s15-muted" style={{ fontSize: 20, marginTop: 12, marginBottom: 0 }}>
              {tr('anchorHint')}
            </p>
          </div>
        ) : null}

        {step === 3 ? (
          <LanguageToggle
            locale={lang}
            onChange={chooseLang}
            labels={{ en: 'English', hi: 'हिंदी' }}
            groupLabel={tr('languageQuestion')}
          />
        ) : null}

        {step === 4 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sizes.map((option) => {
              const active = scale === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setScale(option.value)}
                  aria-pressed={active}
                  data-testid={`text-size-${option.value}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: layout.minButtonHeight,
                    padding: '12px 20px',
                    borderRadius: layout.radius,
                    border: `${layout.borderWidth}px solid ${active ? colors.teal : colors.border}`,
                    background: active ? colors.tealSoft : colors.surface,
                    color: colors.ink,
                    cursor: 'pointer',
                    fontFamily: typography.fontFamily,
                  }}
                >
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{tr(option.key)}</span>
                  <span style={{ fontSize: option.sample, color: colors.ink }}>
                    {lang === 'hi' ? 'आज की बात' : 'Today'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {step === 5 ? (
          <div className="s15-grid-2">
            <BigButton
              label={tr('allow')}
              variant={camera ? 'primary' : 'secondary'}
              onClick={() => setCamera(true)}
              fullWidth
              testId="camera-allow"
            />
            <BigButton
              label={tr('notNow')}
              variant={!camera ? 'primary' : 'secondary'}
              onClick={() => setCamera(false)}
              fullWidth
              testId="camera-not-now"
            />
          </div>
        ) : null}

        {step === 6 ? (
          <div className="s15-grid-2">
            <BigButton
              label={tr('allow')}
              variant={voice ? 'primary' : 'secondary'}
              onClick={() => setVoice(true)}
              fullWidth
              testId="voice-allow"
            />
            <BigButton
              label={tr('notNow')}
              variant={!voice ? 'primary' : 'secondary'}
              onClick={() => setVoice(false)}
              fullWidth
              testId="voice-not-now"
            />
          </div>
        ) : null}
      </div>

      <div className="s15-grid-2">
        {step > 0 ? (
          <BigButton label={tr('back')} variant="secondary" onClick={() => setStep(step - 1)} fullWidth testId="onboarding-back" />
        ) : (
          <span />
        )}
        {step < TOTAL_STEPS - 1 ? (
          <BigButton
            label={tr('next')}
            onClick={goNext}
            fullWidth
            testId="onboarding-next"
          />
        ) : (
          <BigButton label={busy ? '…' : tr('finishOnboarding')} onClick={() => void finish()} fullWidth testId="onboarding-finish" disabled={busy} />
        )}
      </div>
      {step === 0 ? <p className="s15-muted" style={{ marginTop: 12 }}>{tr('startHint')}</p> : null}
      <div style={{ marginTop: 16 }}>
        <a href={withBasePath('/privacy')} style={{ fontSize: 20 }}>
          {tr('privacyLink')}
        </a>
      </div>
    </Card>
  );
}
