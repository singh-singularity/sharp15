# Sharp15 — plan for Google sign-in and user accounts

Status: **Phase 1 code is written; setup steps are in
`docs/google-sign-in-setup.md`.** Sign-in stays off until the Supabase and
Google Cloud values are set. The current backup also still uses a Google
Sheet and an 8-letter device code (see `docs/google-sheet-setup.md`).

## Why we need this

- A device code is a shared secret. Anyone with the code can read or write
  that row. A user cannot tell if a row is really theirs.
- Data lives in one cell of the Sheet. The user cannot see a clean progress
  table in Excel, and one code has no login.
- If Mom uses a new phone or clears the browser, she must keep the 8-letter
  code to get her data back. A Google sign-in gives her one tap instead.
- Google sign-in also lets a family member open a read-only progress view
  without sharing the device code.

## Choice of service

The site is static (GitHub Pages) and has no server of its own. We need a
hosted service that does Google sign-in and stores a small amount of data.
Recommended: **Supabase** (Google OAuth login + Postgres database with
row-level security, free tier). It fits the plan already noted in
`docs/google-sheet-setup.md` ("move to Supabase before real user data").

Alternative: **Firebase Authentication + Firestore** (Google product, free
Spark tier). Pick it only if the user wants a Google-only stack and no SQL.
Do not build our own login or store passwords.

Both need a Google Cloud project to create a Google OAuth client. The user
must do that part in their own Google account, like the Sheet setup.

## What changes in the app (when we build it)

1. Add the Supabase client to `apps/web` and two build-time variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public by design; row-level security
     protects the rows)
2. Add a **Sign in with Google** button on the start screen and in Settings.
   Keep the page usable without sign-in (device-only mode) until the user
   chooses to sign in.
3. After sign-in, upload the current browser data to the user's account, if
   that is newer than what is on the server.
4. Replace the 8-letter device code with the Google account as the owner key.
   Keep the code for one release so old Sheet data can be imported.
5. Save progress as rows, not as one big cell:
   - `profiles`: user id, display name, language, settings.
   - `sessions`: user id, date, score, points, games, right answers.
   - `attempts`: user id, date, skill area, level, accuracy.
   - `hearing_checks`: user id, date, result band, SNR.
   Row-level security: `auth.uid() = user_id` for reading and writing. A
   caregiver link uses a separate read-only share token.
6. The History page progress table and CSV download already exist in the app.
   With rows in the database, the same table can be built for all devices,
   and a parent or doctor can be given a read-only link.
7. Data export: keep the JSON export and add a "Download my data" CSV of the
   progress table.

## What stays the same

- No raw audio or video is uploaded. Only scores, levels, timings, points and
  settings.
- No public leaderboards, no push messages, no pressure.
- Sharp15 makes no claim to prevent, treat or diagnose dementia or hearing
  loss.
- The app still works offline for a session; sync happens when online.

## Phases

1. **Phase 1 — sign-in and backup.** Supabase project, Google provider,
   sign-in button, upload/download of the whole state row per user.
   Keep the Sheet backup running in parallel.
2. **Phase 2 — readable tables.** Store sessions and attempts as rows.
   Import existing Sheet rows by device code. Retire the Sheet after the
   import is checked.
3. **Phase 3 — family view and export.** Read-only share link with a token,
   per-day progress table across devices, CSV export.
4. **Phase 4 — cleanup.** Remove the device code path and the Apps Script
   deployment, update privacy text and `docs/google-sheet-setup.md`.

## What the user must do in their Google account (later)

These steps are for Phase 1. They are not needed to turn on the current
Sheet backup.

1. Open <https://console.cloud.google.com/> and create a project named
   `Sharp15`.
2. Open **APIs & Services → OAuth consent screen**. Choose **External**, fill
   the app name `Sharp15`, your email, and save.
3. Open **APIs & Services → Credentials → Create credentials → OAuth client
   ID**. Application type: **Web application**.
4. Add the redirect URI that Supabase shows for Google sign-in (it looks like
   `https://<project>.supabase.co/auth/v1/callback`).
5. Copy the **Client ID** and **Client secret** into Supabase: **Authentication
   → Providers → Google**.
6. In Supabase **Authentication → URL Configuration**, add the site URL
   `https://singh-singularity.github.io/sharp15/`.

Test data only until Phase 2 is checked. Anyone with the site URL can reach
the sign-in button, so the Google OAuth consent screen and row-level security
must be set before real users.
