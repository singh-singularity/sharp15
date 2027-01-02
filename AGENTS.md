# Sharp15 — Project brief

## Mission

Build Sharp15: a 12–15 minute daily brain-fitness app + website for adults 40–80.
Primary persona: "Mom" — 60s, Hindi/English, reading glasses, low tech confidence, uses it every morning with chai. If Mom can't use it unaided, it's not done.

## What the product does

- Daily session (~12 min): 2-min hand warm-up → 3 adaptive games from different domains → 3-min dual-task (answer with fingers on camera) → 1-min recap.
- Domains: memory, processing speed, pattern, match/attention, logic, language/speech, hearing/listening, visual-spatial, motor/dual-task. (The product text says "8 domains" and lists 9. We implement all 9 listed domains.)
- Camera "referee": on-device hand tracking (MediaPipe Hand Landmarker, 21 landmarks) judges hand poses and movement sequences.
- Voice in/out: every instruction spoken (Hindi/English); voice-answer games.
- Monthly hearing screen (Digits-in-Noise). Screening only, never a diagnosis.
- History: today / 7 days / 30 days / all time, per domain + composite.
- Family view: optional read-only caregiver dashboard + weekly summary.
- Rhythm: 4-week foundation block, then a 1-week booster block every 3 months.

## Tech stack (do not change without asking)

- Monorepo: Turborepo + pnpm, TypeScript strict everywhere.
- apps/mobile: React Native via Expo (SDK latest), expo-router, Skia for games.
- apps/web: Next.js (App Router) — landing, web play, caregiver dashboard.
- packages/core: GameModule contract, registry, session planner, adaptive engine, scoring.
- packages/motion: landmark math (normalise, angles, templates, DTW, judge).
- packages/ui: senior-friendly design system shared by mobile + web.
- packages/voice: TTS + STT wrappers, answer matcher (Hindi/English).
- supabase/: Postgres schema + migrations, RLS, Edge Functions, Storage.
- Offline: SQLite queue on device, syncs when online.
- Push: Expo notifications. Analytics: PostHog (no PII in events).
- Tests: Vitest (packages), Jest + RNTL (mobile), Playwright (web), Maestro (mobile E2E).

## Non-negotiable UX rules (senior-first)

- Base text 22pt+, buttons min 64px tall, max 2 primary actions per screen.
- Warm off-white background, WCAG AA contrast minimum (aim AAA for text).
- No flashing, no fast scrolling, no countdown pressure on first attempts.
- Every audio has captions; every visual has a spoken prompt.
- Kind feedback only: no red X's, no "wrong." Use "Let's try another".
- One-tap start from home: "Start today's session".
- Hindi + English, switchable anytime; all strings in i18n files.

## Game contract (every game must implement)

```ts
interface GameModule {
  id: string; domain: Domain; inputs: Input[]; // touch|voice|camera|audio
  levels: [1, 20];
  render(level: number, emit: (e: GameEvent) => void): ReactNode;
  score(events: GameEvent[]): Result;
}
type Result = { accuracy: number; reactionMs: number; level: number;
  durationS: number; extra?: Record<string, unknown> };
```

Each game ships with: unit tests, captions, spoken prompt, 3 difficulty presets, offline play, one entry in games/registry.ts.

## Adaptive engine

- 2 correct in a row → level +1; 1 wrong → level -1 (targets ~70–85% success).
- Planner picks 3 games from domains not played in the last 48h.
- Domain score = 7-day average vs the user's own week-1 baseline (never vs strangers).

## Camera referee spec

- Capture front camera 30fps (frames never leave device) → MediaPipe 21 landmarks → normalise (wrist = origin, scale by palm length wrist→middle MCP, mirror left hand)
- → bone vectors → joint angles + fingertip gaps (pinch if < 0.25 palm length)
- → match template: angles ±15°, hold ≥ 0.8s, confidence ≥ 0.6; sequences via DTW
- → feedback: green ring + spoken praise. Store only scores/angles/timings.
- All thresholds live in one config file so they can be tuned.

## Data model (Supabase)

users, sessions, game_attempts, move_attempts, voice_attempts, hearing_checks, daily_scores, weekly_reports, caregiver_links. Row-level security: user sees own rows; caregiver sees only linked user, read-only, by invite.

## API (Edge Functions)

POST /sessions · POST /attempts (kind: game|voice|move|hearing)
GET /history?range=1d|7d|30d|all · GET /report/weekly · POST /caregiver/invite

## Privacy & claims

- No raw video or audio stored by default. Export + delete-my-data in Settings.
- Never claim to prevent, treat or diagnose dementia or hearing loss.
- Seated movements only; "stop if anything hurts" shown before motor sections.

## How you work (every step)

1. Read this file + docs/steps/stepN.md.
2. Write a short plan and list files.
3. Write tests first where practical, then code.
4. Run lint, typecheck, tests.
5. Summarise: what changed, how to run it, what to check by hand, open questions.
6. Update the "Lessons" section below. Never skip failing tests; never invent APIs; ask if a requirement is ambiguous. Keep commits small: stepN: <what>.

## Implementation notes (where the build differs from this brief, and why)

- **Games are logic in core + renderers per app.** Each game is a `GameDefinition` in `packages/core/src/games/*`: `createRound(level, rng, trial)` (pure, deterministic) and `score(events)`. Each app binds renderers in `apps/*/src/games/registry.ts` and exposes the full `GameModule` (`render` included). This keeps round logic unit-testable without a device, and avoids React Native code in the web bundle.
- **Web camera referee** lives in `apps/web/src/components/CameraReferee.tsx` (MediaPipe `@mediapipe/tasks-vision`, on-device). The same math lives in `packages/motion` and is shared by the spike app.
- **Mobile** renders the choice-style rounds with React Native components and speaks with `expo-speech`. Camera/voice on mobile are behind the same contract but are not yet wired to native modules in this pass (see Lessons).
- **Data**: the web app is local-first (`localStorage`), the mobile app is local-first (`expo-sqlite`), and both can sync to Supabase Edge Functions when env keys are set. Supabase is optional for offline play.
- **Voice STT**: web uses the browser Web Speech API. No raw audio is stored anywhere.
- **Skia** is declared in mobile deps; games currently use platform primitives so one logic layer serves both apps.

## Lessons

- **Camera referee start/stop races.** `CameraReferee` starts as soon as it opens (the opening button is already a user tap). React Strict Mode mounts, stops and mounts again in dev, so `start()` uses a generation counter and drops any camera stream or landmarker that finishes loading after a stop. A failed GPU landmarker falls back to CPU. Count mode waits for a hand in view before it takes an answer, so an empty room does not count as zero.
- **Spoken feedback must finish.** In `PlayStep`, the next round waits for the feedback sentence to end (with a 6 s cap) instead of cutting it off after 1.1 s. `joinSpeech` in `RoundView` joins spoken parts without doubled full stops.
- **First session is a level check.** `buildSessionPlan` gives a player with no saved attempts `level-check` (`levelCheck` in `packages/core/src/games/dailyMix.ts`), then a recap. It asks five questions in each of the eight thinking skill areas, in turn (40 rounds, no camera). Its ladder (`GameDefinition.ladder`, `upStep: 2`, `downStep: 1`, one answer per step) climbs from level 7 so five questions find each area's level. `SessionPlayer` saves one attempt per area; after that, sessions are the Daily Mix and `startingLevels` uses those levels. `levelCheck` and `dailyMix` share the `mixedGame` builder in `dailyMix.ts`. `startLevelsFor` in `apps/web/src/lib/plan.ts` starts the level check at `LEVEL_CHECK_START` (7).
- **One Daily Mix session, with question sets.** `makeDailyMix(variant)` in `packages/core/src/games/dailyMix.ts` builds one daily game (22–26 rounds): each of the 8 thinking skill areas gets one game from its pool and asks 1–3 questions in a row (`dailyMixSchedule(variant)`), and 4 of the 7 camera exercises rotate in after every second thinking block. `variant` rotates the games, sets and camera rounds; the same variant gives the same session. `buildSessionPlan` picks a variant with `rng.int(0, 9999)` for a returning player, stores it on the session step (`SessionStep.variant`), and `SessionPlayer` rebuilds the game with `makeDailyMix(step.variant)`. `dailyMix` (variant 0) is only the registry default for tests. Each round carries `mix` metadata; `PlayStep` tags trial events with `mixDomain`, and the shared `scoredMix` scorer returns `extra.byDomain`, so `SessionPlayer` saves one attempt per domain. Games in the pools: Spot the Match, Quick Tap, Quick Maths, Bazaar Maths, Sort by the Rule, Light the Tiles, Card Pairs, Shopping List, Word Jumble, Read & Recall, Find the Fruit, Colour Word, Odd One Out, What Comes Next, Rangoli Repeat, Route Recall, Mirror Image, Which Tone First, Sound Match. `daily-mix` and `level-check` are not in `SLOT_GAMES`.
- **Calm look and comeback cues.** `PlayStep` shows a progress bar (`round-bar`) that fills as rounds pass, and feedback is wrapped in `.s15-celebrate` / `.s15-pop` (opacity and a small scale, disabled under `prefers-reduced-motion`). The recap hero uses the dark teal gradient (`.s15-hero`), per-skill bars sorted by accuracy, a "Best today" chip, and a Share button that copies one line. Home shows today's goal, the best streak (`bestStreak`) and the most improved skill this week (`mostImprovedDomain`, last 7 days vs the 7 before; hidden when nothing improved). No badges, no pushy reminders.
- **Hindi switch works everywhere.** Every screen header (and the landing page) has an English/हिंदी toggle that saves the profile locale. Onboarding uses `t(lang, ...)` with its own local choice, so picking हिंदी on the first screen changes every text and button at once, before the profile is saved. The home greeting is "Namaste" in both languages, and game content has Indian items (dal, atta, paneer, roti, thali, kurta, tulsi, diya, auto, samosa, mandir, temple, kites and rupees).
- **Live correction prompts on camera.** `poseHint` in `packages/motion` names what to change (open fingers, close the fist, straighten the index, straighten two fingers, fold the other fingers, pinch the thumb). `ArmRaiseCounter` reports raise/lower/show-hand, and `SwitchJudge` is checked per hand. `CameraReferee` shows the prompt in a bar over the video (for Rabbit and Gun it says which hand is wrong). `poseHint` has unit tests with the fixture hands. The 19-round mix also has Trace a Shape (`TraceJudge`: fingertip must touch each waypoint in order, guide drawn on the video canvas), Thumb Touches (`ThumbSequenceJudge`: thumb to index, middle, ring, little finger; hand must open between touches) and Stand and Sit (`SitStandJudge`: full-body pose from MediaPipe PoseLandmarker lite; hip-to-knee ratio seated → standing → seated, 2–3 reps with chair safety wording).
- **Camera referee decides, not the player.** Hand rounds start the camera at once (no second "turn on camera" tap, no primary "I did it" button). The round moves on only when the camera sees the movement: one-hand poses (`PoseJudge`), two-hand Rabbit-and-Gun steps (`SwitchJudge`, ordered left/right, so the hands must really swap), finger counts, and arm raises (`ArmRaiseCounter`, wrist up then down). A manual "I did it" button appears only after a camera error, and "Skip for now" is always a small link. Sit-to-stand uses a second on-device model (PoseLandmarker) in the same `CameraReferee`; the other modes use HandLandmarker. The safety card now names a sturdy chair for the standing round, because the user asked for sit-to-stand (the earlier seated-only rule no longer fits that round).
- **Adaptive rules (level guide).** 3 correct in a row moves up one level; fast correct answers count double (game `fastMs`, default 2500 ms), so two quick answers move up; 2 misses in a row move down. The Daily Mix keeps one ladder per skill area (`SkillLadders` in `packages/core/src/adaptive.ts`): each round uses its skill area's level (`dailyMix.domainAt(trial)`), and a result changes only that area. Daily Mix scoring stores each area's final level in `extra.byDomain[domain].level` and saves one attempt per area with that level, so History and Family view are per skill. The next day each area starts one level below its own last level (`startingLevels` in `apps/web/src/lib/plan.ts`); a new area starts at 3.
- **Chrome drops speak() right after cancel().** `createWebSpeaker` queues one sentence, calls `cancel()`, then `speak()` after ~70 ms, and waits for `voiceschanged` when the voice list is empty. Tests in real Chrome confirmed the first utterance now uses Samantha and the hearing check speaks its digits.
- **Speech input errors.** `useSpeechInput.start` returns whether listening started. `no-speech` and `aborted` may retry (fluency restarts); any other error stops the mic and shows the tap fallback, so a missing or blocked microphone can never cause a restart loop.

- **Four practice vectors and a next-day recommender.** `packages/core/src/vectors.ts` scores four vectors (cognitive, physical, hearing, eyes). Each vector holds several tests (game ids) with different weights (for example `sit-to-stand` 1.3, `hand-switch` 1.1, `warm-up` 0.6); a game can feed two vectors (Spot the Match: cognitive 1.0, eyes 0.6). Each attempt gets recency weight `r = 0.5^(ageInDays/7)`. Test score = `100 * (0.85 * accuracy + 0.15 * level/20)`; vector score = weighted mean of its test scores; confidence = `1 - 0.5^(weightedPlays/4)`. Next level per test: `level >= 90%` accuracy adds 1, under 80% removes 1, 80–90% keeps it (the 85% "just right" target from the Wilson 2019 error-rate work, used as a design target, not a human law); 10+ days away eases down 1. Practice need = `(1 - score/100) + 0.35*min(daysSince,14)/14 (+0.1 after 10 days)`; unseen tests get 0.4 so new games still appear. `recommendPicks` in `dailyMix.ts` picks the highest-need game per thinking area and the 4 highest-need camera exercises (ties rotate with `variant`); `buildSessionPlan` uses only attempts from before today for picks and stores them on `SessionStep.picks`; `SessionPlayer` calls `makeDailyMix(variant, picks)`. `scoredMix` now adds `byDomain[domain].tests[gameId]` (accuracy, level, trials); `SessionPlayer` saves it as `attempt.extra.tests`, which `vectorSummary` reads (old attempts without tests fall back to `domain:<name>` weights). `startingLevels` uses `recommendedLevels`. The weakest vector is shown as “Today we give extra care to …” on Home and “Tomorrow we will practise more …” on the recap; History shows the four practice areas. No vector score is ever shown inside a session.
- **Duolingo-style habits, kept gentle.** `packages/core/src/engagement.ts`: `streakState` gives each streak two automatic rest days (a missed day does not break the streak; three missed days in a row do); `streakMilestone` names 3/7/14/21/30/50/75/100/150/200/365 days; `dailyQuests` gives three small goals today (one right answer, one body/hand move, finish the session), easiest first; `daysAway` powers the welcome-back message after 3+ days. Home shows the streak with a “Rest day used” chip, the milestone, the little goals, the welcome-back card and the focus vector. The in-session chip shows the zone (“Warm-up”, “Just right”, “A little challenge”) instead of “Level N”, and a correct answer that raises a level shows a “Level up!” chip. `Card` sets its background inline, so a card with a className background (like the recap `s15-hero`) must also pass that background in `style` or the inline cream wins and white text becomes unreadable. The habit anchor: onboarding (step 2 of 6) asks what daily routine comes before the session (`routineAnchor` + `routineAnchorText` on the profile; presets chai, breakfast, walk, lunch, tea, prayer, paper, or own words, and an empty choice is allowed). Home shows one soft line above the Start button: “After morning chai, your session is ready.” No alarms, no clock times, no timers. The next-day hook: `nextStreakMilestone` gives days left to the next badge; when today is not done and a streak is alive, Home shows a “One short session today keeps your N-day streak” card with the badge countdown and the rest-day note; when today is done, Home and the recap say “Come back tomorrow to keep your N-day streak” (plus tomorrow’s focus and the badge countdown). No loss warnings, no timers, no push.
- **Less time pressure.** Quick Tap (`quick-tap`) is self-paced: no shrinking bar, no timeout, `fastMs: 0` (no speed bonus); the flower is tapped only for the marigold, else the player taps “Not the marigold”. Spot the Match flash time never drops below 700 ms. Shopping List shows a calm progress ring with an eye icon instead of a ticking number. Fluency still has its 60 s timer but is not in the Daily Mix.
- **First session is shorter and shows the hands; points and an energy bar.** The level check asks three questions per thinking skill area (`LEVEL_CHECK_TRIALS = 3`), not five, so the first session is less repetitive. It also adds four hand-only camera rounds (`LEVEL_CHECK_CAMERA_ROUNDS`: Mirror the Pose, Trace a Shape, Rabbit and Gun, Thumb Touches) after every six thinking rounds, so a new player sees the camera referee on day one. The hearing area has a new game, Listen and Answer (`listen-answer`, in `packages/core/src/games/hearing.ts`): a short spoken number question such as “What is five plus three?” or “पाँच और तीन का जोड़ कितना होता है?”, with number words from `packages/core/src/hearing/words.ts`. The question is audio only (the screen shows only “Listen. Then type the answer.”); the player types the answer on a keypad. It sits in the hearing pool, and the level check uses it in place of Which Tone First. The monthly hearing check (`/hearing`) now speaks the same kind of easy question (level 1 in `generateListenQuestion`, answers under 10) over the noise and asks the player to type the answer; the SNR staircase and the screening disclaimer are unchanged. Points: `questionPoints` in `packages/core/src/points.ts` gives 10 points for a right answer and 5 extra for a fast one; a miss gives 0 and never takes points away. `AppState.points` sums all points and shows on Home. `PlayStep` shows a points chip, an energy bar that fills with right answers, and “+10 points” in the feedback card; the session header and recap show points earned this session.
- **Google sign-in, Phase 1 (optional Supabase backup).** `apps/web/src/lib/cloud.ts` reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. When both are set, `GoogleAccount` shows a “Sign in with Google” button on the landing page and in Settings; when either is empty it renders nothing (Settings says sign-in is off) and the app behaves as before. Sign-in uses Supabase OAuth (PKCE) and returns to `/settings` (with base path). After the Sheet check finishes and a user is signed in, the app reads the user's row in `public.user_state` (`supabase/migrations/20260102000000_user_state.sql`, RLS `auth.uid() = user_id`): the newer copy wins, otherwise local progress is uploaded once; later changes upsert the whole state row about 0.6 s after the change, like the Sheet backup. Sign out keeps local data and stops cloud writes. “Delete all my data” also deletes the signed-in user's row. The Sheet backup keeps running in parallel. Setup: `docs/google-sign-in-setup.md`.
- **Gerijoy rebrand, name key and senior profile.** The visible brand is Gerijoy (i18n `appName`, metadata, landing, onboarding, export files); internal package names, `localStorage` keys and the repo stay `sharp15` so old data still loads. Onboarding has 7 steps: name, about you (optional age and gender), routine anchor, language, text size, camera, voice. `UserProfile.age` and `UserProfile.gender` are optional and live inside the saved state, so the Sheet row remembers them. The Sheet script still accepts only 8-letter codes, so `nameToCode` in `apps/web/src/lib/remote.ts` hashes the lower-case trimmed name into the same 8-letter code every time; the name is the user's key. `claimName` in `AppContext` either loads an existing row for that name (returning player) or saves the new profile. Settings can load progress by name or by code. Two players with the same name share one row: prototype limit, fix with real accounts (Supabase Phase 1).
- **50,000-question bank and 104-round adaptive first test.** `packages/core/src/questionBank.ts` generates 10 question types × 10 levels × 100 variants = 10,000 deterministic four-choice questions, in English and Hindi: Number Recall, Quick Count, Quick Maths, Missing Number, Number Series, Picture Pattern, Opposites, Odd One Out, Mirror Shapes, Listen and Add. Each type maps to a skill area. `levelCheck` is now 100 bank questions (each type 10 times, interleaved) plus 4 hand camera rounds = 104 rounds. `GameDefinition.onAnswer` lets the first test adapt inside a type: a quick correct answer (within the type's `fastMs`) raises that type's level by two, a slower right answer raises it by one, and a miss lowers it; other types keep their levels. `PlayStep` calls `onAnswer` before the next round is created. The saved skill-area level and per-type test level come from the measured bank levels, doubled to the 1–20 ladder scale (the Daily Mix maps 1–20 back to 1–10), so the Daily Mix starts each area at the level the first test measured. `BANK_GAMES` adds one 3-question daily game per bank type to the Daily Mix pools (`bank-tile-count`, `bank-number-recall`, `bank-quick-maths`, `bank-missing-number`, `bank-opposites`, `bank-odd-emoji`, `bank-number-series`, `bank-symbol-pattern`, `bank-mirror-shape`, `bank-listen-maths`), mapping the 1–20 level to the bank's 1–10. Bank question variants come from the round rng only (no shared used-list), so replay with the same seed is identical.
- **Flame streak and warmer look.** `apps/web/src/components/Flame.tsx` draws the SVG flame used on Home, onboarding, the landing page, the header and the recap. Home has a dark teal hero with a flame streak badge (grey when no streak, lit otherwise), a 7-day strip (done / today / missed), points and streak chips. `globals.css` adds the `.gj-*` styles (hero, week strip, landing hero, feature cards, onboarding progress, button press shadow, gentle flame flicker that stops under `prefers-reduced-motion`). `SpokenText` on a dark hero must get `color="#ffffff"`, because its inline colour beats a `.gj-hero h1` rule. `Card` now has a soft shadow; `BigButton` primary is a teal gradient with a press shadow.
- **Static site on GitHub Pages + Google Sheet backup.** The web app is a static export (`output: 'export'`, `apps/web/out`); GitHub Pages only serves files, so there is no server route. `NEXT_PUBLIC_BASE_PATH` sets the `/<repo>` base path (Links and router handle it; raw `<a href>` uses `withBasePath`). Backup goes through a Google Apps Script web app (`docs/google-sheet-backend.gs`, setup in `docs/google-sheet-setup.md`): `GET ?action=read&code=` and `POST {action:'save',code,updatedAt,state}` with a `text/plain` body (no CORS preflight). The Sheet keeps one row per 8-letter device code (columns code, updatedAt, savedAt, state; the whole state is one cell, so it must stay under ~45,000 characters). `NEXT_PUBLIC_SHEET_URL` is baked in at build time; when it is empty, `backupAvailable` is false, Settings shows `backupOff`, and the app saves in the browser only. Anyone with the URL and a code can read or write that row: prototype only, move to Supabase before real user data. `apps/web/e2e/mock-sheet.mjs` mimics the script for local smoke tests; Playwright starts it and passes its URL to the dev server. `apps/web/.data/` is old local data and is not used now.
