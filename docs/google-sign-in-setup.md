# Sharp15 Google sign-in setup (Phase 1, Supabase)

Status: **code is written** (Phase 1 of `docs/google-sign-in-plan.md`). Sign-in
stays off in the app until you do the steps below and add two GitHub repo
variables. The Sheet backup keeps working in parallel.

**Limits, read first.** Phase 1 saves the whole app state as one row per
signed-in user. Anyone with the site link sees the "Sign in with Google"
button, so before you invite real users: keep the Google OAuth consent screen
in **Testing** and add only test Gmail addresses, or publish it and accept
that anyone with a Google account can sign in. Do not use real user data until
you finish the checks in "Test after setup".

## Part A: Supabase (do this first)

1. Open <https://supabase.com> and sign in. Click **New project**.
   - Name: `sharp15`
   - Database password: choose one and keep it safe (you will not need it for
     the app itself).
   - Region: the one closest to you (for India: `South Asia (Mumbai)`).
   - Wait for the project to finish setting up (1–2 minutes).
2. Find your **project ref**. It is in the browser address:
   `https://supabase.com/dashboard/project/<project-ref>`. Or open
   **Project Settings → General → Reference ID**. Write it down.
3. Copy the API values: **Project Settings → API** (in newer dashboards:
   **Project Settings → Data API** and **API Keys**).
   - **Project URL**: looks like `https://<project-ref>.supabase.co`.
   - **anon public** key (the long `eyJ...` string). This key is public by
     design. Row-level security protects the rows.
4. Turn on the Google provider: **Authentication → Sign In / Providers →
   Google**. Toggle **Enable**. Keep this page open. Copy the **Callback URL
   (for OAuth)**: it looks like
   `https://<project-ref>.supabase.co/auth/v1/callback`. You need it in Part B.
5. Set the redirect addresses: **Authentication → URL Configuration**.
   - **Site URL**: `https://singh-singularity.github.io/sharp15/`
   - **Redirect URLs**: add these two lines and save:
     - `https://singh-singularity.github.io/sharp15/settings`
     - `http://127.0.0.1:3100/settings` (only for local dev)
6. Create the table: **SQL Editor → New query**. Paste the whole file
   `sharp15/supabase/migrations/20260102000000_user_state.sql` and click
   **Run**. You should see "Success". This creates `public.user_state` with
   row-level security: a signed-in user can read, write and delete only their
   own row (`auth.uid() = user_id`). There are no public read policies.

## Part B: Google Cloud

1. Open <https://console.cloud.google.com/>. At the top, click the project
   list, then **New project**. Name: `Sharp15`. Click **Create** and select it.
2. Open **APIs & Services → OAuth consent screen**.
   - User type: **External**. Click **Create**.
   - App name: `Sharp15`. User support email: your Gmail address. Developer
     contact email: your Gmail address.
   - **Audience**: keep **External**. **Testing** is fine for the first test.
   - **Contact information**: your email. Save and continue through the steps
     without adding extra scopes or test users, then click **Back to
     dashboard**.
   - While the app is in **Testing**, only Gmail addresses listed under
     **Audience → Test users** can sign in. Add each friend or family member
     who will test. Later, click **Publish app** to allow any Google account
     (Google may ask for verification only if you request sensitive scopes;
     basic email/profile is fine).
3. Open **APIs & Services → Credentials → Create credentials → OAuth client
   ID**.
   - Application type: **Web application**.
   - Name: `Sharp15 web`.
   - **Authorized JavaScript origins**: add
     `https://<project-ref>.supabase.co` (replace `<project-ref>` with the
     value from Part A).
   - **Authorized redirect URIs**: add the **Callback URL** from Part A
     (step 4): `https://<project-ref>.supabase.co/auth/v1/callback`.
   - Click **Create**.
4. Copy the **Client ID** and **Client secret**.
5. Go back to Supabase: **Authentication → Sign In / Providers → Google**.
   Paste the Client ID and Client secret. Make sure **Enable** is on. Click
   **Save**.

## Part C: Local test

Put these lines in `sharp15/apps/web/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
NEXT_PUBLIC_SHEET_URL=<your Sheet /exec URL, optional>
```

Run `pnpm --filter @sharp15/web dev`, open
<http://127.0.0.1:3100/play>, finish setup, then open **Settings**. Under
**Google account**, click **Sign in with Google**, pick your Google account,
and you come back to Settings. It should show "Signed in as <email>" and
"✓ Saved to your Google account". In Supabase **Table Editor → user_state**
there should be one row with your user id (`auth.users` has the same id).

Sign in on a second browser with the same Google account: the name and
progress should come back from the account row.

## Part D: Turn it on for the live site (GitHub Pages)

1. On GitHub, open `singh-singularity/sharp15`. Go to **Settings → Secrets and
   variables → Actions → Variables → New repository variable**.
2. Add `NEXT_PUBLIC_SUPABASE_URL` with the Project URL.
3. Add `NEXT_PUBLIC_SUPABASE_ANON_KEY` with the anon public key.
4. Open **Actions → Deploy web to GitHub Pages → Run workflow → Run
   workflow** on `main`. Wait for the deploy job to finish.

The workflow file `.github/workflows/pages.yml` already passes both variables
to the build. Without them the site shows "Google sign-in is off in this
copy" in Settings and everything else works as before.

## Test after setup

1. Open the live site in a fresh browser window (or private window) and check
   landing and Settings show **Sign in with Google**.
2. Sign in, finish a session, check Settings shows "✓ Saved to your Google
   account" and the Sheet still shows "✓ Saved on the server".
3. Open a second browser, sign in with the same Google account, check the
   progress comes back.
4. Sign out, then open Settings → Delete all my data, and check the
   `user_state` row is gone in Supabase.
5. Try a different Google account: it must not see the first account's row.

## What Phase 1 does not do yet

- The progress table in History still comes from this browser's data (it is
  the same after sign-in sync, but there are no per-session rows in Postgres
  yet). Phase 2 moves sessions and attempts into tables.
- The 8-letter device code and Sheet backup stay on (retired in Phase 4).
- No family read-only link yet (Phase 3).
