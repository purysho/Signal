import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const ORIGIN = 'http://127.0.0.1:4173';
const BASE = `${ORIGIN}/Signal/`;

function nav(page: Page, name: string) {
  return page.locator('.primary-nav').getByRole('button', { name, exact: true });
}

function libraryCard(page: Page, cardId: string) {
  return page.locator(`article[data-card-id="${cardId}"]`);
}

async function openFresh(page: Page) {
  await page.goto('/');
  await expect(page.locator('article[data-card-id="builtin-pair-work"]')).toBeVisible();
  await expect(page.getByTestId('readonly-banner')).toHaveCount(0);
}

async function blurToBody(page: Page) {
  await page.locator('#main-content').click({ position: { x: 8, y: 8 } });
}

test('first load: local-only library, pending release downloads and no third-party requests', async ({ page }) => {
  const requests: string[] = [];
  const pageErrors: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await openFresh(page);
  await expect(page.locator('#library-heading')).toHaveText('Instructions at a glance');
  await expect(page.locator('.card-tile')).toHaveCount(12);
  await expect(page.getByTestId('readonly-banner')).toHaveCount(0);

  await nav(page, 'Settings').click();
  await expect(page.getByTestId('release-status')).toContainText('Pending release');
  const artifacts = page.locator('.download-button');
  await expect(artifacts).toHaveCount(6);
  const hrefs = await artifacts.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  expect(hrefs).toEqual([
    'https://github.com/purysho/Signal/releases/latest/download/Signal-Windows-x64-Setup.exe',
    'https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-arm64.dmg',
    'https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-x64.dmg',
    'https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.AppImage',
    'https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.deb',
    'https://github.com/purysho/Signal/releases/latest/download/SHA256SUMS.txt',
  ]);

  expect(requests.length).toBeGreaterThan(0);
  for (const url of requests) expect(url.startsWith(ORIGIN)).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('golden path: pair work copy, reload persistence, frozen display and 1920×1080 PNG export', async ({ page }) => {
  await openFresh(page);

  const pairCard = libraryCard(page, 'builtin-pair-work');
  await pairCard.getByRole('button', { name: 'Show', exact: true }).click();
  const overlay = page.getByTestId('stage-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId('stage-view')).toContainText('Pair work');
  await expect(overlay.getByTestId('stage-view')).toContainText('Ask your partner three questions');
  await expect(page.locator('.app-shell')).toHaveAttribute('aria-hidden', 'true');

  await page.keyboard.press('Escape');
  await expect(overlay).toHaveCount(0);

  await nav(page, 'Display').click();
  const preview = page.locator('.stage-preview-frame').getByTestId('stage-view');
  await expect(preview).toContainText('Pair work');
  await expect(page.getByTestId('fit-status')).toContainText('Text fits the 1920×1080 export area.');

  // Edit the live card. The display snapshot must stay frozen until "Apply changes".
  await nav(page, 'Cards').click();
  await pairCard.getByRole('button', { name: 'Edit — Pair work' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Title (English)', { exact: true }).fill('Talk to your partner');
  await editor.getByLabel('Instruction (English)', { exact: true }).fill('Ask three questions, then swap.');
  await editor.getByRole('button', { name: 'Save card' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Card saved.' })).toBeVisible();
  await expect(pairCard).toContainText('Talk to your partner');

  await nav(page, 'Display').click();
  await expect(preview).toContainText('Pair work');
  await expect(preview).not.toContainText('Talk to your partner');
  await page.getByRole('button', { name: 'Apply changes' }).click();
  await expect(preview).toContainText('Talk to your partner');
  await expect(preview).toContainText('Ask three questions, then swap.');

  // Export the displayed card as a real 1920×1080 PNG.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export PNG/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^signal-.*\.png$/);
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const bytes = readFileSync(filePath as string);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect(bytes.readUInt32BE(16)).toBe(1920);
  expect(bytes.readUInt32BE(20)).toBe(1080);

  // Reload: the applied display change is persisted locally.
  await page.reload();
  await expect(page.locator('#library-heading')).toBeVisible();
  await nav(page, 'Display').click();
  await expect(page.locator('.stage-preview-frame').getByTestId('stage-view')).toContainText('Talk to your partner');
});

test('shortcuts: demo routines, blank/clear, typing suppression and paused restore after reload', async ({ page }) => {
  await openFresh(page);
  await page.getByRole('button', { name: 'Load the example' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText('Replace with the example?');
  await confirm.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByText('Example loaded with two routines and shortcuts 1–4.')).toBeVisible();

  await blurToBody(page);
  await page.keyboard.press('1');
  const overlay = page.getByTestId('stage-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId('stage-view')).toContainText('Listen');
  await page.keyboard.press('b');
  await expect(overlay.getByTestId('stage-view')).toHaveAttribute('data-state', 'blank');
  await expect(overlay).not.toContainText('Listen');
  await page.keyboard.press('Escape');
  await expect(overlay).toHaveCount(0);

  // Present the Think · Pair · Share routine and navigate with the keyboard.
  await nav(page, 'Routines').click();
  await page.getByRole('button', { name: 'Present routine — Think · Pair · Share' }).click();
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId('stage-view')).toContainText('Think');
  await page.keyboard.press('ArrowRight');
  await expect(overlay.getByTestId('stage-view')).toContainText('Pair work');
  await page.keyboard.press('ArrowRight');
  await expect(overlay.getByTestId('stage-view')).toContainText('Group work');
  await page.keyboard.press('ArrowRight');
  await expect(overlay.getByTestId('stage-view')).toContainText('Group work');
  await page.keyboard.press('ArrowLeft');
  await expect(overlay.getByTestId('stage-view')).toContainText('Pair work');
  await page.keyboard.press('b');
  await expect(overlay.getByTestId('stage-view')).toHaveAttribute('data-state', 'blank');
  await page.keyboard.press('x');
  await expect(overlay).toHaveCount(0);

  // Active stage survives reload but is restored paused, with a toast and no auto-advance.
  await blurToBody(page);
  await page.keyboard.press('3');
  await expect(overlay.getByTestId('stage-view')).toContainText('Quiet');
  await page.reload();
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId('stage-view')).toContainText('Quiet');
  await expect(page.getByText('Display restored and paused after reload.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overlay).toHaveCount(0);

  // Typing digits, B and ? inside the editor must never trigger shortcuts.
  await nav(page, 'Cards').click();
  await libraryCard(page, 'builtin-listen').getByRole('button', { name: 'Edit — Listen' }).click();
  const editor = page.getByRole('dialog');
  const titleInput = editor.getByLabel('Title (English)', { exact: true });
  await titleInput.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' 1b?x');
  await expect(titleInput).toHaveValue('Listen 1b?x');
  await expect(overlay).toHaveCount(0);
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await expect(editor).toHaveCount(0);
});

test('projector: read-only popup receives live snapshots and disconnect returns to the single-screen overlay', async ({ page }) => {
  await openFresh(page);
  const pairCard = libraryCard(page, 'builtin-pair-work');
  await pairCard.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByTestId('stage-overlay')).toBeVisible();

  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByTestId('stage-overlay').getByRole('button', { name: /Move to projector window/ }).click(),
  ]);
  await popup.waitForLoadState('domcontentloaded');
  const display = popup.getByTestId('projector-display');
  await expect(display).toBeVisible();
  await expect(popup.getByTestId('stage-view')).toContainText('Pair work');
  await expect(popup.getByTestId('stage-view')).toContainText('Ask your partner three questions');

  // The URL carries only a random session token — never teacher content or IDs.
  const popupUrl = popup.url();
  expect(popupUrl.startsWith(`${BASE}display.html#`)).toBe(true);
  const token = popupUrl.split('#')[1];
  expect(token).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  expect(popupUrl).not.toContain('Pair');
  expect(popupUrl).not.toContain('pair-work');
  const storage = await popup.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  expect(storage).toEqual({ local: 0, session: 0 });

  // When the projector is open the overlay gives way to the editor and live updates flow through.
  await expect(page.getByTestId('stage-overlay')).toHaveCount(0);
  await nav(page, 'Display').click();
  await expect(page.getByTestId('projector-status')).toContainText('Projector connected');
  await page.locator('.stage-controls .segmented').getByRole('button', { name: 'Both', exact: true }).click();
  await expect(popup.getByTestId('stage-view')).toHaveAttribute('data-language', 'both');
  await expect(popup.getByTestId('stage-view')).toContainText('同伴活动');
  await expect(popup.getByTestId('stage-view')).toContainText('问你的同伴三个问题。');

  await popup.close();
  await expect(page.getByTestId('projector-status')).toContainText('Projector not open');
  await expect(page.getByText('Projector disconnected. Signal is back in single-screen mode.')).toBeVisible();
  await expect(page.getByTestId('stage-overlay')).toBeVisible();
});

test('two tabs: one writer, second tab read-only until explicit takeover', async ({ context }) => {
  const first = await context.newPage();
  await openFresh(first);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.locator('article[data-card-id="builtin-listen"]')).toBeVisible();

  const banner = second.getByTestId('readonly-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Read-only — another Signal tab is editing.');
  await expect(second.getByRole('button', { name: 'New card' })).toBeDisabled();

  await banner.getByRole('button', { name: 'Take over editing' }).click();
  await expect(banner).toHaveCount(0);
  await expect(second.getByRole('button', { name: 'New card' })).toBeEnabled();
  await expect(first.getByTestId('readonly-banner')).toBeVisible();
  await expect(first.locator('#library-heading')).toBeVisible();
  await expect(first.getByRole('button', { name: 'New card' })).toBeDisabled();
});

test('import: malformed backup shows an error dialog and changes nothing; interface language switches', async ({ page }) => {
  await openFresh(page);
  await page.getByTestId('locale-toggle').click();
  await expect(page.locator('#library-heading')).toHaveText('一目了然的课堂指令');
  await expect(page.locator('.card-tile')).toHaveCount(12);
  await page.getByTestId('locale-toggle').click();
  await expect(page.locator('#library-heading')).toHaveText('Instructions at a glance');

  await nav(page, 'Settings').click();
  await page.locator('#signal-import-file').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ this is not json'),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('import-error')).toHaveAttribute('data-error-code', 'malformed_json');
  await expect(dialog.getByTestId('import-error')).toContainText('not valid JSON');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await expect(dialog).toHaveCount(0);

  await nav(page, 'Cards').click();
  await expect(page.locator('.card-tile')).toHaveCount(12);
});

test('offline: the generated service worker serves the app shell with the network disabled', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#library-heading')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload();
    await expect(page.locator('#library-heading')).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const keys = await caches.keys();
        if (keys.length === 0) return 0;
        const cache = await caches.open(keys[0]);
        return (await cache.keys()).length;
      }),
    )
    .toBeGreaterThan(3);

  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#library-heading')).toBeVisible();
    await expect(page.locator('.card-tile')).toHaveCount(12);
    await nav(page, 'Display').click();
    await expect(page.locator('.stage-preview-panel')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('routines: a teacher can create or upload their own card inside a routine and it becomes a step', async ({ page }) => {
  await openFresh(page);
  await nav(page, 'Routines').click();
  await page.getByRole('button', { name: 'Load the example' }).click();
  const confirm = page.getByRole('dialog');
  await confirm.getByRole('button', { name: 'Load example', exact: true }).click();
  await expect(confirm).toHaveCount(0);

  await page.locator('.routine-list__select').filter({ hasText: 'Think · Pair · Share' }).click();
  const detail = page.locator('.routine-detail');
  await expect(detail).toContainText('Routine steps');

  // Create a custom card from inside the routine: it is saved and appended as the next step.
  await detail.getByRole('button', { name: 'Create / upload card', exact: true }).click();
  const editor = page.getByRole('dialog');
  await expect(editor).toContainText('Create a card');
  await editor.getByLabel('Title (English)', { exact: true }).fill('Exit ticket');
  await editor.getByLabel('Instruction (English)', { exact: true }).fill('Write one thing you learned today.');
  await editor.getByRole('button', { name: 'Save card' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByText('Card saved and added to the routine.')).toBeVisible();
  await expect(detail.locator('.routine-steps')).toContainText('Exit ticket');
  await expect(detail.locator('.routine-steps')).toContainText('Write one thing you learned today.');

  // Create a custom card from the new-routine panel: it becomes the selected first card.
  await page.locator('.new-routine-form').getByRole('button', { name: 'Create / upload a card', exact: true }).click();
  const editor2 = page.getByRole('dialog');
  await editor2.getByLabel('Title (English)', { exact: true }).fill('Warm-up');
  await editor2.getByLabel('Instruction (English)', { exact: true }).fill('Write one question you still have.');
  await editor2.getByRole('button', { name: 'Save card' }).click();
  await expect(editor2).toHaveCount(0);
  await expect(page.locator('.new-routine-form select option:checked')).toContainText('Warm-up');

  // Both custom cards persist locally after reload and can be presented as routine steps.
  await page.reload();
  await expect(page.locator('#library-heading')).toBeVisible();
  await nav(page, 'Routines').click();
  await page.locator('.routine-list__select').filter({ hasText: 'Think · Pair · Share' }).click();
  await expect(page.locator('.routine-detail .routine-steps')).toContainText('Exit ticket');
  await nav(page, 'Cards').click();
  await expect(page.locator('.card-tile')).toHaveCount(14);
  await expect(page.locator('.card-tile').filter({ hasText: 'Warm-up' })).toHaveCount(1);
});

test.describe('phone layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('fits a phone viewport without horizontal overflow and can show a card', async ({ page }) => {
    await openFresh(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await libraryCard(page, 'builtin-pair-work').getByRole('button', { name: 'Show', exact: true }).click();
    const overlay = page.getByTestId('stage-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByTestId('stage-view')).toContainText('Pair work');
    await expect(overlay.getByRole('button', { name: 'Exit display' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});
