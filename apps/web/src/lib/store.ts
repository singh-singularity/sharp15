import type {
  AttemptRecord,
  HearingCheckRecord,
  SessionRecord,
  UserProfile,
} from '@sharp15/core';

export interface PendingSync {
  id: string;
  endpoint: 'sessions' | 'attempts' | 'hearing';
  payload: unknown;
}

export interface Invite {
  code: string;
  createdAt: string;
}

export interface AppState {
  version: 1;
  profile: UserProfile | null;
  attempts: AttemptRecord[];
  sessions: SessionRecord[];
  hearingChecks: HearingCheckRecord[];
  invites: Invite[];
  pendingSync: PendingSync[];
  /** Points earned for right answers. A miss never takes points away. */
  points: number;
}

const KEY = 'sharp15.v1';

export function emptyState(): AppState {
  return {
    version: 1,
    profile: null,
    attempts: [],
    sessions: [],
    hearingChecks: [],
    invites: [],
    pendingSync: [],
    points: 0,
  };
}

export function loadState(): AppState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return { ...emptyState(), ...parsed, version: 1 };
  } catch {
    return emptyState();
  }
}

export function saveState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage may be full or blocked (private mode). The session still works in memory.
  }
}

export function clearState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** Full JSON export of everything stored on the device. */
export function exportState(state: AppState): string {
  return JSON.stringify(
    {
      app: 'Sharp15',
      exportedAt: new Date().toISOString(),
      note: 'No video or audio is stored. This file has scores, timings, settings and invites only.',
      ...state,
    },
    null,
    2,
  );
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  locale: 'en',
  textScale: 1,
  speechRate: 0.85,
  volume: 1,
  createdAt: new Date().toISOString(),
  cameraConsent: true,
  voiceConsent: true,
  onboarded: false,
};
