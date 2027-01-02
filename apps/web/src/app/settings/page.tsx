'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import {
  BigButton,
  Card,
  LanguageToggle,
  colors,
  layout,
  type StringKey,
} from '@sharp15/ui/web';
import { AppProvider, useApp } from '@/components/AppContext';
import { AppHeader, Page, useRequireProfile } from '@/components/AppHeader';
import { GoogleAccount } from '@/components/GoogleAccount';
import { backupAvailable } from '@/lib/remote';

const TEXT_SIZES: Array<{ value: number; key: StringKey; sample: number }> = [
  { value: 1, key: 'textSizeNormal', sample: 22 },
  { value: 1.25, key: 'textSizeLarge', sample: 28 },
  { value: 1.5, key: 'textSizeHuge', sample: 34 },
];

function SettingsInner() {
  const ok = useRequireProfile();
  const router = useRouter();
  const { state, locale, tr, updateProfile, downloadExport, resetAll, deviceCode, backupStatus, restoreFromCode, authAvailable } =
    useApp();
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const [loadMsg, setLoadMsg] = useState<StringKey | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (!ok || !state.profile) {
    return (
      <Page>
        <p>…</p>
      </Page>
    );
  }

  const profile = state.profile;

  const flashSaved = () => {
    setSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1800);
  };

  const change = (patch: Parameters<typeof updateProfile>[0]) => {
    updateProfile(patch);
    flashSaved();
  };

  return (
    <Page>
      <AppHeader backHref="/play" title={tr('settingsTitle')} />
      <main data-testid="settings">
        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('language')}</h2>
          <LanguageToggle
            locale={locale}
            onChange={(next) => change({ locale: next })}
            labels={{ en: tr('english'), hi: tr('hindi') }}
            groupLabel={tr('language')}
          />
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('textSize')}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {TEXT_SIZES.map((option) => {
              const active = profile.textScale === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => change({ textScale: option.value })}
                  aria-pressed={active}
                  data-testid={`settings-text-size-${option.value}`}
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
                  }}
                >
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{tr(option.key)}</span>
                  <span style={{ fontSize: option.sample }}>
                    {locale === 'hi' ? 'आज की बात' : 'Today'}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('speechRate')}</h2>
          <p className="s15-muted" style={{ fontSize: 20, marginBottom: 4 }}>
            {tr('slower')} — {tr('faster')}: {Math.round(profile.speechRate * 100)}%
          </p>
          <input
            type="range"
            min={0.6}
            max={1.3}
            step={0.05}
            value={profile.speechRate}
            aria-label={tr('speechRate')}
            data-testid="speech-rate"
            onChange={(e) => change({ speechRate: Number(e.target.value) })}
          />
          <h2 style={{ fontSize: 26, marginTop: 16 }}>{tr('volume')}</h2>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={profile.volume}
            aria-label={tr('volume')}
            data-testid="volume"
            onChange={(e) => change({ volume: Number(e.target.value) })}
          />
          {saved ? (
            <p
              role="status"
              data-testid="saved"
              style={{ color: colors.success, fontWeight: 700, marginTop: 12, marginBottom: 0 }}
            >
              ✓ {tr('saved')}
            </p>
          ) : null}
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('accountTitle')}</h2>
          {authAvailable ? (
            <GoogleAccount showHint testIdPrefix="settings-google" />
          ) : (
            <p className="s15-muted" style={{ fontSize: 20, marginBottom: 0 }}>
              {tr('googleOff')}
            </p>
          )}
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('backupTitle')}</h2>
          {!backupAvailable ? (
            <p className="s15-muted" style={{ fontSize: 20, marginBottom: 0 }}>
              {tr('backupOff')}
            </p>
          ) : (
          <>
          <p className="s15-muted" style={{ fontSize: 20 }}>
            {tr('backupHint')}
          </p>
          <p style={{ fontSize: 20, marginBottom: 4 }}>
            {tr('backupNameLabel')}: <strong>{profile.name}</strong>
          </p>
          <p style={{ fontSize: 20, marginBottom: 4 }}>{tr('backupCodeLabel')}</p>
          <p
            data-testid="backup-code"
            style={{
              fontSize: 30,
              fontWeight: 800,
              letterSpacing: 4,
              fontFamily: 'ui-monospace, Menlo, monospace',
              margin: '0 0 8px',
              userSelect: 'all',
            }}
          >
            {deviceCode || '…'}
          </p>
          <p
            role="status"
            data-testid="backup-status"
            style={{
              fontSize: 20,
              marginBottom: 12,
              fontWeight: 700,
              color: backupStatus === 'error' ? colors.coral : colors.inkSoft,
            }}
          >
            {backupStatus === 'saving'
              ? tr('backupSaving')
              : backupStatus === 'error'
                ? tr('backupError')
                : backupStatus === 'saved'
                  ? `✓ ${tr('backupSaved')}`
                  : ''}
          </p>
          <label htmlFor="backup-code-input" style={{ display: 'block', fontSize: 20, marginBottom: 4 }}>
            {tr('backupLoadLabel')}
          </label>
          <input
            id="backup-code-input"
            data-testid="backup-load-input"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              setLoadMsg(null);
            }}
            autoCapitalize="words"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={40}
          />
          <div style={{ marginTop: 12 }}>
            <BigButton
              label={loadingCode ? '…' : tr('backupLoad')}
              variant="secondary"
              disabled={loadingCode}
              testId="backup-load"
              onClick={async () => {
                setLoadingCode(true);
                setLoadMsg(null);
                const result = await restoreFromCode(codeInput);
                setLoadingCode(false);
                setLoadMsg(
                  result === 'ok'
                    ? 'backupLoadOk'
                    : result === 'not-found'
                      ? 'backupLoadNotFound'
                      : result === 'invalid'
                        ? 'backupLoadInvalid'
                        : 'backupLoadError',
                );
                if (result === 'ok') setCodeInput('');
              }}
            />
          </div>
          {loadMsg ? (
            <p
              role="status"
              data-testid="backup-load-msg"
              style={{
                fontSize: 20,
                fontWeight: 700,
                marginTop: 10,
                marginBottom: 0,
                color: loadMsg === 'backupLoadOk' ? colors.success : colors.coral,
              }}
            >
              {tr(loadMsg)}
            </p>
          ) : null}
          </>
          )}
        </Card>

        <Card style={{ marginBottom: layout.spacing.md }}>
          <h2 style={{ fontSize: 26 }}>{tr('dataSection')}</h2>
          <p className="s15-muted" style={{ fontSize: 20 }}>
            {tr('exportHint')}
          </p>
          <BigButton
            label={tr('exportData')}
            variant="secondary"
            onClick={downloadExport}
            testId="export-data"
          />
          <div style={{ marginTop: 16 }}>
            {!confirming ? (
              <BigButton
                label={tr('deleteData')}
                variant="secondary"
                onClick={() => setConfirming(true)}
                testId="delete-data"
              />
            ) : (
              <div
                data-testid="delete-confirm"
                style={{
                  background: colors.coralSoft,
                  border: `${layout.borderWidth}px solid ${colors.coral}`,
                  borderRadius: layout.radius,
                  padding: layout.spacing.md,
                }}
              >
                <p style={{ fontSize: 22 }}>{tr('deleteConfirm')}</p>
                <div className="s15-grid-2">
                  <BigButton
                    label={tr('deleteYes')}
                    onClick={() => {
                      resetAll();
                      router.replace('/play');
                    }}
                    testId="delete-yes"
                  />
                  <BigButton
                    label={tr('cancel')}
                    variant="secondary"
                    onClick={() => setConfirming(false)}
                    testId="delete-cancel"
                  />
                </div>
              </div>
            )}
          </div>
        </Card>

        <Link href="/privacy" style={{ fontSize: 22 }}>
          {tr('privacyLink')}
        </Link>
      </main>
    </Page>
  );
}

export default function SettingsPage() {
  return (
    <AppProvider>
      <SettingsInner />
    </AppProvider>
  );
}
