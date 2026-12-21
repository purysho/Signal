#!/usr/bin/env node
// Captures real screenshots of the built app for README and docs.
// Usage: npm run build && npm run capture:screenshots
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'docs', 'screenshots');
const BASE = 'http://127.0.0.1:4173/Signal/';

mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], { cwd: ROOT, stdio: 'ignore' });

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Static server did not start on 127.0.0.1:4173');
}

function nav(page, name) {
  return page.locator('.primary-nav').getByRole('button', { name, exact: true });
}

async function main() {
  await waitForServer();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.locator('#library-heading').waitFor();
  await page.locator('.card-tile').first().waitFor();
  await page.waitForTimeout(300);

  await page.screenshot({ path: resolve(OUT, 'library.png') });

  await nav(page, 'Display').click();
  await page.locator('.stage-preview-frame').waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(OUT, 'display.png') });

  await nav(page, 'Routines').click();
  await page.getByRole('button', { name: 'Load the example' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Load example', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT, 'routines.png') });

  await nav(page, 'Settings').click();
  await page.getByTestId('release-status').waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: resolve(OUT, 'settings.png') });

  await nav(page, 'Cards').click();
  await page.locator('article[data-card-id="builtin-pair-work"]').getByRole('button', { name: 'Show', exact: true }).click();
  const overlay = page.getByTestId('stage-overlay');
  await overlay.waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: resolve(OUT, 'stage.png') });

  await browser.close();
  console.log('Captured screenshots in docs/screenshots/');
}

try {
  await main();
} finally {
  server.kill();
}
