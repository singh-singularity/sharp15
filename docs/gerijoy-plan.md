# Gerijoy — launch plan (2-hour build, shipped)

Gerijoy is the senior-friendly daily brain-fitness app (formerly Sharp15). This plan covers the VC/angel demo build: identity, name-based Google Sheet memory, adaptive first test from a 10,000-question bank, richer Elevate/Lumosity-style question types, a flame streak, and a warmer look.

## What shipped

1. **Brand and look**
   - Visible brand is **Gerijoy** (landing, onboarding, header, metadata, share line, export file names).
   - New landing page: dark teal hero, flame art, four feature cards, honest claims kept.
   - New Home hero: flame streak badge, 7-day strip, points/streak chips.
   - `Flame` SVG component with gentle flicker (off under reduced motion); buttons and cards have depth.

2. **Name is the key (Google Sheet memory)**
   - Onboarding asks: name, age, gender (optional), routine anchor, language, text size, camera, voice.
   - The name is hashed to the Sheet's 8-letter code every time (`nameToCode`), so the same name loads the same row on any device without changing the deployed Apps Script.
   - Returning name → old row and profile come back; new name → new row saved under the name code.
   - Age and gender live in `profile` inside the saved state (so they are in the Sheet row too).
   - Settings can load progress by name or by 8-letter code.

3. **10,000-question bank (Elevate/Lumosity-style types)**
   - `packages/core/src/questionBank.ts`: 10 types × 10 levels × 100 variants = 10,000 deterministic bilingual four-choice questions:
     Number Recall, Quick Count, Quick Maths, Missing Number, Number Series, Picture Pattern, Opposites, Odd One Out, Mirror Shapes, Listen and Add.
   - Bank games also joined the Daily Mix pools, so every daily session can draw the new question types.

4. **Adaptive first test, 64 rounds**
   - 60 bank questions (each type 6 times, interleaved) + 4 hand camera rounds.
   - After every answer (`onAnswer`): quick correct → that type's level +1; two slow correct → +1; miss → −1. Other types are untouched.
   - Each type's new level builds the next question of that type from the bank.
   - History still saves one result per skill area and per game test.

5. **Flame streak**
   - Home/recap/landing/header show the flame. Home shows a 7-day strip (played / today / missed).
   - Existing gentle streak rules stay: two automatic rest days per streak, milestones, no loss warnings.

## Checks run

- `pnpm lint` — pass
- `pnpm typecheck` — pass
- `pnpm --filter @sharp15/core test` — 224 tests pass (includes 10,000 bank validation and adaptive first-test tests)
- `pnpm --filter @sharp15/ui test` — 30 tests pass (contrast + i18n)
- `pnpm --filter @sharp15/web test` — 13 Playwright tests pass (onboarding age/gender, 64-round first test, name-key restore across browsers, backup, mobile width)
- Production build with `NEXT_PUBLIC_BASE_PATH=/sharp15` — see commit notes

## Honest limits / next steps

- Two players with the same name share one Sheet row. Real accounts (Supabase Phase 1) fix this.
- Existing players from before this build had random device codes; they load old data by typing that old code in Settings once.
- The bank is generated deterministically in code (not a 10,000-row file), so the static site stays small and every id always gives the same question.
- The Daily Mix adapts per skill area (3-up / 2-down, fast answer counts double); the first test adapts per question type after every answer.
- Google sign-in is still off until the Supabase variables are added (see `docs/google-sign-in-setup.md`).
