'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_SPEECH_RATE,
  createWebSpeaker,
  type Speaker,
} from '@sharp15/voice';
import { t, type Locale, type StringKey } from '@sharp15/ui';
import type { AttemptRecord, HearingCheckRecord, SessionRecord, UserProfile } from '@sharp15/core';
import {
  DEFAULT_PROFILE,
  emptyState,
  exportState,
  loadState,
  saveState,
  uid,
  type AppState,
  type Invite,
} from '@/lib/store';
import {
  backupAvailable,
  fetchRemote,
  getDeviceCode,
  getLocalUpdatedAt,
  hasProgress,
  loadRemote,
  nameToCode,
  pushRemote,
  resolveBackupCode,
  setDeviceCode,
  setLocalUpdatedAt,
} from '@/lib/remote';
import { withBasePath } from '@/lib/basePath';
import {
  cloudAvailable,
  currentUser,
  deleteCloudState,
  getSupabase,
  loadCloudState,
  saveCloudState,
  signInWithGoogle as startGoogleSignIn,
  signOutCloud,
  type CloudUser,
} from '@/lib/cloud';

export type BackupStatus = 'idle' | 'saving' | 'saved' | 'error';
export type RestoreResult = 'ok' | 'not-found' | 'invalid' | 'error';

interface AppContextValue {
  ready: boolean;
  state: AppState;
  locale: Locale;
  tr: (key: StringKey, vars?: Record<string, string | number>) => string;
  speak: (text: string, opts?: { locale?: Locale }) => void;
  stopSpeaking: () => void;
  speaking: boolean;
  updateProfile: (patch: Partial<UserProfile>) => void;
  setProfile: (profile: UserProfile) => void;
  addAttempt: (attempt: AttemptRecord) => void;
  addAttempts: (attempts: AttemptRecord[]) => void;
  saveSession: (session: SessionRecord) => void;
  addHearingCheck: (check: HearingCheckRecord) => void;
  /** Add points earned for right answers. Never negative. */
  addPoints: (points: number) => void;
  createInvite: () => Invite;
  replaceState: (next: AppState) => void;
  seedDemo: () => void;
  resetAll: () => void;
  downloadExport: () => void;
  /** 8-character backup code for this device (prototype server backup). */
  deviceCode: string;
  backupStatus: BackupStatus;
  restoreFromCode: (raw: string) => Promise<RestoreResult>;
  /**
   * Finish setup under a name. The name is the key in the Sheet: a returning
   * name loads the old row ('loaded'), a new name saves the new profile ('new').
   */
  claimName: (name: string, profile: UserProfile) => Promise<'new' | 'loaded' | 'collision'>;
  /** Fill the app with a sample week so a demo is ready in one tap. Not saved to the server. */
  startDemo: () => Promise<void>;
  /** True when Supabase sign-in values are set at build time. */
  authAvailable: boolean;
  /** The signed-in Google user, or null. */
  authUser: CloudUser | null;
  /** Backup status of the Google account row. */
  cloudStatus: BackupStatus;
  signInGoogle: () => void;
  signOutGoogle: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => emptyState());
  const [ready, setReady] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const speakerRef = useRef<Speaker | null>(null);
  const [deviceCode, setDeviceCodeState] = useState('');
  const [backupStatus, setBackupStatus] = useState<BackupStatus>('idle');
  /** False until the first server check finishes, so early writes cannot overwrite a newer backup. */
  const hydratedRef = useRef(false);
  /** True once this device has ever had real data, so a reset still clears the server copy. */
  const hadProgressRef = useRef(false);
  const [authUser, setAuthUser] = useState<CloudUser | null>(null);
  const [cloudStatus, setCloudStatus] = useState<BackupStatus>('idle');
  /** True after the Sheet check finishes, so Google sync starts from one settled state. */
  const [sheetChecked, setSheetChecked] = useState(false);
  /** False until the account row has been read and merged, so early writes cannot overwrite it. */
  const cloudHydratedRef = useRef(false);
  /** Set by "Delete all my data" so the next empty state is not uploaded again. */
  const cloudSkipRef = useRef(false);

  useEffect(() => {
    const local = loadState();
    setState(local);
    setReady(true);
    const code = getDeviceCode();
    setDeviceCodeState(code);
    if (!code || !backupAvailable) {
      hydratedRef.current = true;
      setSheetChecked(true);
      return;
    }
    const initialLocalAt = getLocalUpdatedAt();
    if (hasProgress(local)) hadProgressRef.current = true;
    const controller = new AbortController();
    void (async () => {
      const remote = await fetchRemote(code, controller.signal);
      if (controller.signal.aborted) return;
      const localAtNow = Math.max(initialLocalAt, getLocalUpdatedAt());
      if (remote && remote.updatedAt > localAtNow && hasProgress(remote.state)) {
        // The server copy is newer: take it (for example after the browser data was cleared).
        hydratedRef.current = false;
        setState({ ...emptyState(), ...remote.state, version: 1 });
        saveState(remote.state);
        setLocalUpdatedAt(remote.updatedAt);
        hadProgressRef.current = true;
        setBackupStatus('saved');
        hydratedRef.current = true;
        return;
      }
      hydratedRef.current = true;
      if (hasProgress(local) && (!remote || remote.updatedAt < initialLocalAt)) {
        // Local data exists but the server has no copy or an older one: upload it once.
        const at = Math.max(initialLocalAt, Date.now());
        setLocalUpdatedAt(at);
        setBackupStatus('saving');
        const ok = await pushRemote(code, local, at);
        if (!controller.signal.aborted) setBackupStatus(ok ? 'saved' : 'error');
      } else if (remote) {
        setBackupStatus('saved');
      }
    })().finally(() => {
      if (!controller.signal.aborted) setSheetChecked(true);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (ready) saveState(state);
  }, [state, ready]);

  // Back up every change to the server about half a second after it happens.
  useEffect(() => {
    if (!ready || !hydratedRef.current || !backupAvailable) return;
    if (hasProgress(state)) hadProgressRef.current = true;
    else if (!hadProgressRef.current) return;
    const code = deviceCode || getDeviceCode();
    if (!code) return;
    const at = Date.now();
    setLocalUpdatedAt(at);
    setBackupStatus('saving');
    const timer = setTimeout(() => {
      void pushRemote(code, state, at).then((ok) => {
        setBackupStatus(ok ? 'saved' : 'error');
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [state, ready, deviceCode]);

  // Google sign-in state (optional). Without Supabase values this stays null.
  useEffect(() => {
    if (!cloudAvailable) return;
    let cancelled = false;
    void (async () => {
      const u = await currentUser();
      if (!cancelled) setAuthUser(u);
    })();
    const sb = getSupabase();
    const sub = sb?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        cloudHydratedRef.current = false;
        setAuthUser(null);
        setCloudStatus('idle');
      }
    });
    return () => {
      cancelled = true;
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  // Once the Sheet check is done and a user is signed in, merge local and
  // account data: take the newer copy, else upload the local progress once.
  useEffect(() => {
    if (!sheetChecked || !authUser) return;
    let cancelled = false;
    cloudHydratedRef.current = false;
    setCloudStatus('saving');
    void (async () => {
      const local = loadState();
      const localAt = getLocalUpdatedAt();
      const remote = await loadCloudState(authUser.id);
      if (cancelled) return;
      if (remote && remote.updatedAt > localAt && hasProgress(remote.state)) {
        const next: AppState = { ...emptyState(), ...remote.state, version: 1 };
        setState(next);
        saveState(next);
        setLocalUpdatedAt(remote.updatedAt);
        if (hasProgress(next)) hadProgressRef.current = true;
        setCloudStatus('saved');
      } else if (hasProgress(local)) {
        const at = Math.max(localAt, Date.now());
        setLocalUpdatedAt(at);
        const ok = await saveCloudState(authUser.id, local, at);
        if (!cancelled) setCloudStatus(ok ? 'saved' : 'error');
      } else if (remote) {
        setCloudStatus('saved');
      } else {
        setCloudStatus('idle');
      }
      if (!cancelled) cloudHydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [sheetChecked, authUser]);

  // Back up every change to the signed-in user's row, like the Sheet backup.
  useEffect(() => {
    if (!ready || !cloudAvailable || !authUser || !cloudHydratedRef.current) return;
    if (cloudSkipRef.current) {
      cloudSkipRef.current = false;
      return;
    }
    if (hasProgress(state)) hadProgressRef.current = true;
    else if (!hadProgressRef.current) return;
    const at = Date.now();
    setLocalUpdatedAt(at);
    setCloudStatus('saving');
    const timer = setTimeout(() => {
      void saveCloudState(authUser.id, state, at).then((ok) => {
        setCloudStatus(ok ? 'saved' : 'error');
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [state, ready, authUser]);

  const signInGoogle = useCallback(() => {
    void startGoogleSignIn(withBasePath('/settings'));
  }, []);

  const signOutGoogle = useCallback(() => {
    void (async () => {
      await signOutCloud();
      cloudHydratedRef.current = false;
      setAuthUser(null);
      setCloudStatus('idle');
    })();
  }, []);

  const claimName = useCallback(async (rawName: string, profile: UserProfile): Promise<'new' | 'loaded' | 'collision'> => {
    const clean = rawName.trim();
    const code = nameToCode(clean) ?? getDeviceCode();
    if (backupAvailable) {
      const remote = await fetchRemote(code);
      if (remote && hasProgress(remote.state) && remote.state.profile?.onboarded) {
        // Age is the second check. Same name with another age is another person.
        const oldAge = remote.state.profile.age;
        if (profile.age && oldAge && profile.age !== oldAge) return 'collision';
        const next: AppState = { ...emptyState(), ...remote.state, version: 1 };
        setDeviceCode(code);
        setDeviceCodeState(code);
        setCloudStatus('idle');
        hydratedRef.current = false;
        setLocalUpdatedAt(remote.updatedAt);
        hadProgressRef.current = true;
        setState(next);
        saveState(next);
        setBackupStatus('saved');
        hydratedRef.current = true;
        return 'loaded';
      }
    }
    setDeviceCode(code);
    setDeviceCodeState(code);
    setCloudStatus('idle');
    hydratedRef.current = false;
    const next: AppState = { ...emptyState(), profile: { ...profile, name: clean } };
    hadProgressRef.current = true;
    setLocalUpdatedAt(Date.now());
    setState(next);
    saveState(next);
    setBackupStatus(backupAvailable ? 'saving' : 'idle');
    hydratedRef.current = true;
    return 'new';
  }, []);

  const startDemo = useCallback(async () => {
    const { buildDemoWeek } = await import('@/lib/demo');
    const { attempts, sessions } = buildDemoWeek();
    const name = 'Demo';
    const savedLocale = loadState().profile?.locale === 'hi' ? 'hi' : 'en';
    const profile: UserProfile = {
      ...DEFAULT_PROFILE,
      name,
      locale: savedLocale,
      age: 68,
      gender: 'woman',
      onboarded: true,
      routineAnchor: 'chai',
      createdAt: new Date().toISOString(),
    };
    const next: AppState = {
      ...emptyState(),
      profile,
      attempts,
      sessions,
      points: attempts.length * 10,
    };
    // A demo is sample data only. It stays in this browser and is never uploaded.
    hydratedRef.current = false;
    setState(next);
    saveState(next);
  }, []);

  const restoreFromCode = useCallback(async (raw: string): Promise<RestoreResult> => {
    const code = resolveBackupCode(raw);
    if (!code) return 'invalid';
    if (code === getDeviceCode()) return 'ok';
    if (!backupAvailable) return 'error';
    const result = await loadRemote(code);
    if (result.status === 'not-found') return 'not-found';
    if (result.status === 'error') return 'error';
    const remote = result.record;
    hydratedRef.current = false;
    const next: AppState = { ...emptyState(), ...remote.state, version: 1 };
    setDeviceCode(code);
    setDeviceCodeState(code);
    hadProgressRef.current = hasProgress(next);
    setState(next);
    saveState(next);
    setLocalUpdatedAt(remote.updatedAt);
    setBackupStatus('saved');
    hydratedRef.current = true;
    return 'ok';
  }, []);

  const speaker = useCallback((): Speaker => {
    if (!speakerRef.current) speakerRef.current = createWebSpeaker();
    return speakerRef.current;
  }, []);

  // Create the speaker at once so the browser loads its voice list early.
  useEffect(() => {
    speaker();
  }, [speaker]);

  const locale: Locale = state.profile?.locale ?? 'en';

  const speak = useCallback(
    (text: string, opts?: { locale?: Locale }) => {
      if (!text.trim()) return;
      const s = speaker();
      if (!s.available) return;
      setSpeaking(true);
      s.speak(text, {
        locale: opts?.locale ?? locale,
        rate: state.profile?.speechRate ?? DEFAULT_SPEECH_RATE,
        volume: state.profile?.volume ?? 1,
        onEnd: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    },
    [locale, speaker, state.profile],
  );

  const stopSpeaking = useCallback(() => {
    speaker().stop();
    setSpeaking(false);
  }, [speaker]);

  const mutate = useCallback((fn: (prev: AppState) => AppState) => {
    setState((prev) => fn(prev));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      state,
      locale,
      tr: (key, vars) => t(locale, key, vars),
      speak,
      stopSpeaking,
      speaking,
      updateProfile: (patch) =>
        mutate((prev) =>
          prev.profile ? { ...prev, profile: { ...prev.profile, ...patch } } : prev,
        ),
      setProfile: (profile) => mutate((prev) => ({ ...prev, profile })),
      addAttempt: (attempt) =>
        mutate((prev) => ({
          ...prev,
          attempts: [...prev.attempts, attempt],
          pendingSync: [
            ...prev.pendingSync,
            { id: uid('sync'), endpoint: 'attempts', payload: attempt },
          ],
        })),
      addAttempts: (attempts) =>
        mutate((prev) => ({
          ...prev,
          attempts: [...prev.attempts, ...attempts],
          pendingSync: [
            ...prev.pendingSync,
            ...attempts.map((attempt) => ({
              id: uid('sync'),
              endpoint: 'attempts' as const,
              payload: attempt,
            })),
          ],
        })),
      saveSession: (session) =>
        mutate((prev) => {
          const exists = prev.sessions.some((s) => s.id === session.id);
          return {
            ...prev,
            sessions: exists
              ? prev.sessions.map((s) => (s.id === session.id ? session : s))
              : [...prev.sessions, session],
            pendingSync: [
              ...prev.pendingSync,
              { id: uid('sync'), endpoint: 'sessions', payload: session },
            ],
          };
        }),
      addHearingCheck: (check) =>
        mutate((prev) => ({
          ...prev,
          hearingChecks: [...prev.hearingChecks, check],
          pendingSync: [
            ...prev.pendingSync,
            { id: uid('sync'), endpoint: 'hearing', payload: check },
          ],
        })),
      addPoints: (points) => {
        if (!Number.isFinite(points) || points <= 0) return;
        mutate((prev) => ({ ...prev, points: (prev.points ?? 0) + points }));
      },
      createInvite: () => {
        const code = Array.from({ length: 6 }, () =>
          'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.charAt(Math.floor(Math.random() * 32)),
        ).join('');
        const invite: Invite = { code, createdAt: new Date().toISOString() };
        mutate((prev) => ({ ...prev, invites: [...prev.invites, invite] }));
        return invite;
      },
      replaceState: (next) => setState(next),
      seedDemo: async () => {
        const { buildDemoWeek } = await import('@/lib/demo');
        const { attempts, sessions } = buildDemoWeek();
        mutate((prev) => ({
          ...prev,
          attempts: [...prev.attempts.filter((a) => !a.extra?.demo), ...attempts],
          sessions: [...prev.sessions.filter((s) => !s.id.includes('demo')), ...sessions],
        }));
      },
      resetAll: () => {
        speaker().stop();
        if (authUser) {
          cloudSkipRef.current = true;
          void deleteCloudState(authUser.id);
        }
        setState(emptyState());
        try {
          window.localStorage.removeItem('sharp15.v1');
        } catch {
          // ignore
        }
      },
      deviceCode,
      backupStatus,
      restoreFromCode,
      claimName,
      startDemo,
      authAvailable: cloudAvailable,
      authUser,
      cloudStatus,
      signInGoogle,
      signOutGoogle,
      downloadExport: () => {
        const data = exportState(state);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `gerijoy-data-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    }),
    [
      ready,
      state,
      locale,
      speak,
      stopSpeaking,
      speaking,
      mutate,
      deviceCode,
      backupStatus,
      restoreFromCode,
      claimName,
      startDemo,
      authUser,
      cloudStatus,
      signInGoogle,
      signOutGoogle,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
