import type { AppState } from './store';

/**
 * Online backup through a Google Sheet web app (Google Apps Script).
 * The page sends a simple GET to read and a simple POST to save.
 * Set NEXT_PUBLIC_SHEET_URL at build time to the web app URL (ends with /exec).
 * Without it, the app keeps data in this browser only.
 * See docs/google-sheet-setup.md.
 */
const SHEET_URL = (process.env.NEXT_PUBLIC_SHEET_URL ?? '').trim();

/** True when NEXT_PUBLIC_SHEET_URL is set. */
export const backupAvailable = SHEET_URL.length > 0;

/**
 * Each browser gets an 8-character device code. Its data is saved to one row
 * of the Google Sheet under that code. The same code can be typed on another
 * device to load the data there.
 */
const DEVICE_KEY = 'sharp15.device';
const UPDATED_KEY = 'sharp15.updatedAt';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

export function isValidCode(code: string): boolean {
  return (
    typeof code === 'string' &&
    code.length === CODE_LENGTH &&
    [...code].every((ch) => ALPHABET.includes(ch))
  );
}

export function normalizeCode(raw: string): string | null {
  const code = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return isValidCode(code) ? code : null;
}

function makeCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
  }
  return code;
}

export function getDeviceCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const stored = window.localStorage.getItem(DEVICE_KEY);
    if (stored && isValidCode(stored)) return stored;
    const fresh = makeCode();
    window.localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return '';
  }
}

export function setDeviceCode(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEVICE_KEY, code);
  } catch {
    // ignore
  }
}

export function getLocalUpdatedAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(UPDATED_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function setLocalUpdatedAt(at: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UPDATED_KEY, String(at));
  } catch {
    // ignore
  }
}

export function hasProgress(state: AppState): boolean {
  return Boolean(
    state.profile?.onboarded ||
      state.attempts.length > 0 ||
      state.sessions.length > 0 ||
      state.hearingChecks.length > 0,
  );
}

export interface RemoteRecord {
  code: string;
  updatedAt: number;
  savedAt: string;
  state: AppState;
}

export type LoadResult =
  | { status: 'ok'; record: RemoteRecord }
  | { status: 'not-found' }
  | { status: 'error' };

interface SheetReadBody {
  ok?: boolean;
  error?: string;
  savedAt?: string;
  updatedAt?: number;
  state?: AppState;
}

/** Read one device row from the sheet. Says why it failed so Settings can tell the user. */
export async function loadRemote(code: string, signal?: AbortSignal): Promise<LoadResult> {
  if (!backupAvailable || !isValidCode(code)) return { status: 'error' };
  try {
    const res = await fetch(`${SHEET_URL}?action=read&code=${code}`, { cache: 'no-store', signal });
    if (res.status === 404) return { status: 'not-found' };
    if (!res.ok) return { status: 'error' };
    const body = (await res.json()) as SheetReadBody | null;
    if (!body) return { status: 'error' };
    if (body.ok && body.state && typeof body.updatedAt === 'number') {
      return {
        status: 'ok',
        record: {
          code,
          updatedAt: body.updatedAt,
          savedAt: typeof body.savedAt === 'string' ? body.savedAt : new Date().toISOString(),
          state: body.state,
        },
      };
    }
    if (body.error === 'not-found') return { status: 'not-found' };
    return { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

export async function fetchRemote(code: string, signal?: AbortSignal): Promise<RemoteRecord | null> {
  const result = await loadRemote(code, signal);
  return result.status === 'ok' ? result.record : null;
}

export async function pushRemote(code: string, state: AppState, updatedAt: number): Promise<boolean> {
  if (!backupAvailable || !isValidCode(code)) return false;
  try {
    const res = await fetch(SHEET_URL, {
      method: 'POST',
      // A plain-text body keeps this a "simple" request, so no CORS preflight.
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'save', code, state, updatedAt }),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean } | null;
    return body?.ok === true;
  } catch {
    return false;
  }
}
