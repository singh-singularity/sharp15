# Sharp15 online: GitHub Pages + Google Sheet backup

The web app is a static site on GitHub Pages. Its backup is a small Google
Apps Script web app that reads and writes one Google Sheet. No server of our
own is needed.

**Limits, read first.** Anyone who has the script URL and an 8-letter code can
read or write that row. Google Sheets cells hold about 45,000 characters, so
one device can save about that much data. Google also limits daily script runs.
Use this for the first prototype and usability test, with test data only. Move
to Supabase before real user data.

## Part 1: Make the Google Sheet

1. Open <https://sheets.new> and name the file `Sharp15 backup`.
2. Click **Extensions → Apps Script**.
3. Delete the sample `myFunction` code. Paste the whole file
   `sharp15/docs/google-sheet-backend.gs`. Click **Save**.
4. Click **Deploy → New deployment**. Pick type **Web app**.
   - Description: `Sharp15 backup`
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, then **Authorize access** and allow the script to edit
   your sheet. If Google shows "This app isn't verified", click
   **Advanced → Go to project (unsafe)**. The script is your own code.
6. Copy the **Web app URL**. It ends with `/exec`, for example
   `https://script.google.com/macros/s/AKfy.../exec`.
7. Open the Sheet. A tab named `devices` appears after the first save. Its
   columns are `code`, `updatedAt`, `savedAt`, `state`.

If you change the script later, use **Deploy → Manage deployments → Edit →
Version: New version → Deploy**. A plain Save does not update the live URL.

## Part 2: Run locally with the Sheet

Put the URL in `sharp15/apps/web/.env.local`:

```
NEXT_PUBLIC_SHEET_URL=https://script.google.com/macros/s/AKfy.../exec
```

Then start the app:

```
cd sharp15
pnpm --filter @sharp15/web dev
```

Open <http://127.0.0.1:3100/play>, finish setup, then open Settings. Under
Backup you should see "Saving to server…" then "✓ Saved on the server". Open
the Sheet: there should be one row with your 8-letter code.

To test on a second browser, open Settings there, type the code in "Load data
with another code", and click Load.

Without `NEXT_PUBLIC_SHEET_URL`, Settings shows "Online backup is off in this
copy." The app still works and saves in the browser.

## Part 3: Put the app online on GitHub Pages

The project folder is not a git repo yet. From `sharp15`:

```
git init -b main
git add .
git commit -m "Sharp15 prototype"
git remote add origin https://github.com/singh-singularity/sharp15.git
git push -u origin main
```

(Make the empty repo `sharp15` on GitHub first, or use another name. The
site address follows the repo name.)

Then on GitHub, in the repo:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Secrets and variables → Actions → Variables → New repository
   variable.** Name: `NEXT_PUBLIC_SHEET_URL`. Value: your `/exec` URL.
3. Push to `main`, or open **Actions → Deploy web to GitHub Pages → Run
   workflow**.
4. Wait for the deploy job. The site is at
   `https://<user>.github.io/<repo>/` (for example
   `https://singh-singularity.github.io/sharp15/`).

The workflow builds with base path `/<repo>`. If you later add a custom
domain, remove the `NEXT_PUBLIC_BASE_PATH` line in
`.github/workflows/pages.yml`, add the domain in Pages settings, and push.

## What works online

- All games, the camera referee, voice, history, family view and the hearing
  check run in the browser. Camera needs HTTPS; GitHub Pages gives HTTPS.
- Data saves in the browser (`localStorage`) and backs up to the Sheet under
  the device code.
- Without the Sheet (URL missing or Google down), the app still works and
  says "Server not reachable. Your data is safe on this device."

## Check after the first deploy

1. Open the site URL on a phone. The landing page and Start button load.
2. Finish setup. Home shows the habit line and Start button.
3. Settings → Backup shows "✓ Saved on the server". The Sheet has a new row.
4. Type the code in a second browser and click Load. The name comes back.
5. Start a session. Camera asks permission and opens.
