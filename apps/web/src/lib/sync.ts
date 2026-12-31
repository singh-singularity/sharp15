import type { AppState } from './store';

/**
 * Optional Supabase sync. The app works fully offline without it.
 * Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to turn it on.
 * A call needs the user's Supabase access token (from phone-OTP sign-in) so that
 * row-level security can check who is writing. Without a token nothing is sent.
 */
export function syncConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function apiBase(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  return `${url.replace(/\/$/, '')}/functions/v1`;
}

export interface SyncResult {
  sent: number;
  failed: number;
  skipped: boolean;
}

export async function flushPending(state: AppState, accessToken?: string): Promise<SyncResult> {
  const base = apiBase();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !anon || !accessToken || state.pendingSync.length === 0) {
    return { sent: 0, failed: 0, skipped: true };
  }
  let sent = 0;
  let failed = 0;
  for (const item of state.pendingSync) {
    try {
      const res = await fetch(`${base}/${item.endpoint}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          apikey: anon,
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed, skipped: false };
}
