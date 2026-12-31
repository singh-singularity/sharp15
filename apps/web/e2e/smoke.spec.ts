import { test, expect, type Page } from '@playwright/test';

const PROFILE = {
  name: 'Asha',
  locale: 'en',
  textScale: 1,
  speechRate: 0.85,
  volume: 1,
  createdAt: new Date().toISOString(),
  cameraConsent: false,
  voiceConsent: false,
  onboarded: true,
};

interface SeedExtra {
  attempts?: unknown[];
  sessions?: unknown[];
  hearingChecks?: unknown[];
  invites?: unknown[];
}

/** Seed saved state once, before the app loads. Later client-side changes stay. */
async function seed(page: Page, extra: SeedExtra = {}) {
  const state = {
    version: 1,
    profile: PROFILE,
    attempts: [],
    sessions: [],
    hearingChecks: [],
    invites: [],
    pendingSync: [],
    ...extra,
  };
  await page.addInitScript((value) => {
    if (!window.localStorage.getItem('sharp15.v1')) {
      window.localStorage.setItem('sharp15.v1', JSON.stringify(value));
    }
  }, state);
}

function attempt(overrides: Record<string, unknown>) {
  return {
    id: `a-${Math.random().toString(36).slice(2)}`,
    kind: 'game',
    gameId: 'shopping-list',
    domain: 'memory',
    level: 5,
    accuracy: 0.85,
    reactionMs: 900,
    durationS: 60,
    completedAt: new Date().toISOString(),
    ...overrides,
  };
}

test('landing page shows honest claims and a start link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('landing-honest')).toContainText(/does not prevent, treat or diagnose/i);
  await expect(page.getByTestId('landing-start')).toBeVisible();
});

test('new user completes onboarding and reaches home', async ({ page }) => {
  await page.goto('/play');
  await expect(page.getByTestId('onboarding')).toBeVisible();
  await page.getByTestId('name-input').fill('Asha');
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('anchor-chai').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('camera-not-now').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('voice-not-now').click();
  await page.getByTestId('onboarding-finish').click();
  await expect(page.getByText('Namaste, Asha')).toBeVisible();
  await expect(page.getByTestId('start-session')).toBeVisible();
  await expect(page.getByTestId('habit-cue')).toContainText('After morning chai, your session is ready.');
});

test('session starts with the safety card, then the level check; stop saves and returns home', async ({ page }) => {
  await seed(page);
  await page.goto('/play');
  await expect(page.getByTestId('start-session')).toBeVisible();
  await page.getByTestId('start-session').click();

  await expect(page.getByTestId('session')).toBeVisible();
  await expect(page.getByTestId('safety-card')).toBeVisible();
  await expect(page.getByTestId('safety-card')).toContainText(/Stop if anything hurts/);

  await page.getByTestId('safety-ok').click();
  await expect(page.getByTestId('play-step')).toBeVisible();
  await expect(page.getByTestId('play-step')).toHaveAttribute('data-game', 'level-check');
  await expect(page.getByTestId('mix-skill')).toBeVisible();

  await page.getByTestId('session-exit').click();
  await expect(page.getByTestId('start-session')).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem('sharp15.v1') ?? '{}'));
  expect(saved.sessions.length).toBe(1);
  expect(saved.sessions[0].completedAt).toBeNull();
  expect(saved.sessions[0].attemptIds).toEqual([]);
});

test('history page shows composite score, chart and domains from saved attempts', async ({ page }) => {
  await seed(page, {
    attempts: [
      attempt({ gameId: 'shopping-list', domain: 'memory', accuracy: 0.9, level: 6 }),
      attempt({ gameId: 'spot-the-match', domain: 'speed', accuracy: 0.7, level: 4 }),
    ],
  });
  await page.goto('/history');
  await expect(page.getByTestId('history')).toBeVisible();
  await expect(page.getByTestId('composite-score')).toBeVisible();
  await expect(page.getByTestId('domain-memory')).toContainText('Memory');
  await expect(page.getByTestId('domain-speed')).toContainText('Speed');
  await expect(page.getByRole('img', { name: 'Overall score' })).toBeVisible();
});

test('history page has an empty state', async ({ page }) => {
  await seed(page);
  await page.goto('/history');
  await expect(page.getByTestId('history-empty')).toBeVisible();
});

test('settings switches language to Hindi and saves it', async ({ page }) => {
  await seed(page);
  await page.goto('/settings');
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('settings').getByRole('button', { name: 'हिंदी' }).click();
  await expect(page.getByRole('link', { name: 'सेटिंग' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem('sharp15.v1') ?? '{}'));
  expect(saved.profile.locale).toBe('hi');
});

test('hearing check intro needs headphones and a quiet room', async ({ page }) => {
  await seed(page);
  await page.goto('/hearing');
  await expect(page.getByTestId('hearing-intro')).toBeVisible();
  await expect(page.getByTestId('hearing-intro')).toContainText(/not a diagnosis/i);
  await expect(page.getByTestId('hearing-start')).toBeDisabled();
  await page.getByTestId('headphones').click();
  await page.getByTestId('quiet-room').click();
  await expect(page.getByTestId('hearing-start')).toBeEnabled();
});

test('family view loads a sample week and creates an invite code', async ({ page }) => {
  await seed(page);
  await page.goto('/caregiver');
  await expect(page.getByTestId('caregiver')).toBeVisible();
  await expect(page.getByTestId('caregiver')).toContainText(/read-only/i);
  await page.getByTestId('load-sample').click();
  await expect(page.getByTestId('sessions-finished')).toHaveText('6');
  await page.getByTestId('create-invite').click();
  await expect(page.getByTestId('invite-code')).toHaveText(/^[A-Z2-9]{6}$/);
});

test('privacy page lists the promises', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByTestId('privacy')).toBeVisible();
  await expect(page.getByTestId('privacy')).toContainText(/never uploaded or stored/i);
});

test('data is backed up to the server and loads on a new device with the code', async ({
  page,
  browser,
}) => {
  await seed(page, {
    attempts: [attempt({ gameId: 'shopping-list', domain: 'memory', accuracy: 0.9, level: 6 })],
  });
  await page.goto('/settings');
  await expect(page.getByTestId('backup-status')).toContainText(/Saved on the server/i, {
    timeout: 15_000,
  });
  const code = (await page.getByTestId('backup-code').textContent())?.trim() ?? '';
  expect(code).toMatch(/^[A-Z2-9]{8}$/);

  // A second browser has no local data. It loads the first device's backup by code.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await page2.goto('/play');
  await page2.getByTestId('name-input').fill('Om');
  await page2.getByTestId('onboarding-next').click();
  await page2.getByTestId('onboarding-next').click();
  await page2.getByTestId('onboarding-next').click();
  await page2.getByTestId('onboarding-next').click();
  await page2.getByTestId('camera-not-now').click();
  await page2.getByTestId('onboarding-next').click();
  await page2.getByTestId('voice-not-now').click();
  await page2.getByTestId('onboarding-finish').click();
  await expect(page2.getByText('Namaste, Om')).toBeVisible();

  await page2.goto('/settings');
  await page2.getByTestId('backup-load-input').fill(code);
  await page2.getByTestId('backup-load').click();
  await expect(page2.getByTestId('backup-load-msg')).toContainText(/Data loaded/i);
  await page2.goto('/play');
  await expect(page2.getByText('Namaste, Asha')).toBeVisible();
  const loaded = await page2.evaluate(() => JSON.parse(window.localStorage.getItem('sharp15.v1') ?? '{}'));
  expect(loaded.attempts.length).toBe(1);
  expect(loaded.profile.name).toBe('Asha');
  await other.close();
});

test('pages fit a small phone screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const noOverflow = async () => {
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    return width;
  };
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  expect(await noOverflow()).toBeLessThanOrEqual(1);

  await seed(page);
  for (const path of ['/play', '/history', '/settings', '/caregiver', '/hearing', '/privacy']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await noOverflow(), `${path} overflows a 390px screen`).toBeLessThanOrEqual(1);
  }
});
