import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppState } from './store';

/**
 * Optional Google sign-in and account backup through Supabase.
 * Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY at build time.
 * Without them the app works as before (browser + device-code Sheet backup).
 * Phase 1 saves the whole app state as one row per signed-in user.
 * Row-level security checks auth.uid() = user_id, so a user can read or write
 * only their own row. See docs/google-sign-in-setup.md.
 */
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

/** True when both Supabase build-time values are set. */
export const cloudAvailable = SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;

export interface CloudUser {
  id: string;
  email: string | null;
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!cloudAvailable || typeof window === 'undefined') return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'sharp15.auth',
      },
    });
  }
  return client;
}

function userFromSession(session: { user: { id: string; email?: string | null } } | null): CloudUser | null {
  if (!session) return null;
  return { id: session.user.id, email: session.user.email ?? null };
}

/** The signed-in user, or null. Waits for the OAuth redirect to finish, if any. */
export async function currentUser(): Promise<CloudUser | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return userFromSession(data.session);
  } catch {
    return null;
  }
}

/** Send the browser to Google sign-in, then back to the given in-app path. */
export async function signInWithGoogle(redirectPath: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const redirectTo = `${window.location.origin}${redirectPath}`;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    return !error;
  } catch {
    return false;
  }
}

export async function signOutCloud(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  try {
    await sb.auth.signOut();
  } catch {
    // ignore: the local session is cleared by supabase-js in most cases
  }
}

export interface CloudRecord {
  updatedAt: number;
  state: AppState;
}

const TABLE = 'user_state';

/** Read the signed-in user's saved state. Null when there is none or the call fails. */
export async function loadCloudState(userId: string): Promise<CloudRecord | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from(TABLE)
      .select('state, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { state?: AppState; updated_at?: number };
    if (!row.state || typeof row.updated_at !== 'number') return null;
    return { updatedAt: row.updated_at, state: row.state };
  } catch {
    return null;
  }
}

/** Save the whole state to the signed-in user's row. */
export async function saveCloudState(userId: string, state: AppState, updatedAt: number): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { error } = await sb.from(TABLE).upsert(
      {
        user_id: userId,
        state,
        updated_at: updatedAt,
        saved_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/** Remove the signed-in user's saved row (used by "Delete all my data"). */
export async function deleteCloudState(userId: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { error } = await sb.from(TABLE).delete().eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}
