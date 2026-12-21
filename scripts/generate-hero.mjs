#!/usr/bin/env node
// Builds marketing/hero.png (1600×900) from the real screenshots in docs/screenshots/.
// Run `npm run capture:screenshots` first so the images are from the built app.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const SHOTS = resolve(ROOT, 'docs', 'screenshots');
const OUT_DIR = resolve(ROOT, 'marketing');
const OUT = resolve(OUT_DIR, 'hero.png');

for (const name of ['library.png', 'stage.png']) {
  if (!existsSync(resolve(SHOTS, name))) {
    console.error(`Missing docs/screenshots/${name}. Run "npm run capture:screenshots" first.`);
    process.exit(1);
  }
}

const library = readFileSync(resolve(SHOTS, 'library.png')).toString('base64');
const stage = readFileSync(resolve(SHOTS, 'stage.png')).toString('base64');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1600px; height: 900px; overflow: hidden; }
  body {
    font-family: "Segoe UI", "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", sans-serif;
    background: #f6f1e6;
    color: #14283c;
  }
  .hero { position: relative; width: 1600px; height: 900px; padding: 70px 80px; overflow: hidden; }
  .hero::before {
    content: ""; position: absolute; inset: 0;
    background:
      radial-gradient(720px 520px at 88% 8%, rgba(28, 138, 132, 0.22), transparent 70%),
      radial-gradient(620px 480px at 4% 96%, rgba(240, 178, 60, 0.22), transparent 70%);
  }
  .grid { position: relative; display: grid; grid-template-columns: 560px 1fr; gap: 56px; height: 100%; align-items: center; }
  .brand { display: flex; align-items: center; gap: 16px; margin-bottom: 34px; }
  .mark { width: 56px; height: 56px; border-radius: 16px; background: #173047; display: grid; place-items: center; }
  .mark span { display: block; width: 14px; height: 14px; border-radius: 50%; background: #2fb3a8; box-shadow: 0 0 0 8px rgba(47,179,168,.28), 20px 0 0 #f2b23e; }
  .wordmark { font-size: 30px; font-weight: 800; letter-spacing: 0.22em; }
  .eyebrow { font-size: 17px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #1c8a84; margin-bottom: 18px; }
  h1 { font-size: 68px; line-height: 1.02; letter-spacing: -0.025em; font-weight: 800; margin-bottom: 26px; }
  h1 em { font-style: normal; color: #1c8a84; }
  p.lead { font-size: 23px; line-height: 1.45; color: #3a4a5c; max-width: 520px; margin-bottom: 34px; }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; }
  .chip { font-size: 17px; font-weight: 700; padding: 10px 18px; border-radius: 999px; background: #fff; border: 2px solid #d9d2c3; color: #173047; }
  .chip--teal { background: #173047; border-color: #173047; color: #fff; }
  .stack { position: relative; height: 760px; }
  .shot { position: absolute; border-radius: 22px; overflow: hidden; background: #fff; box-shadow: 0 34px 70px rgba(20, 40, 60, 0.26), 0 0 0 1px rgba(20, 40, 60, 0.08); }
  .shot img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .shot--back { width: 720px; height: 450px; right: 10px; top: 0; transform: rotate(2.4deg); }
  .shot--front { width: 820px; height: 512px; left: 0; bottom: 20px; transform: rotate(-2deg); border: 10px solid #173047; }
  .caption { position: absolute; right: 22px; bottom: 4px; font-size: 15px; font-weight: 700; color: #516275; letter-spacing: 0.04em; }
  .url { margin-top: 30px; font-size: 16px; font-weight: 600; color: #516275; }
</style>
</head>
<body>
  <div class="hero">
    <div class="grid">
      <div>
        <div class="brand">
          <div class="mark"><span></span></div>
          <div class="wordmark">SIGNAL</div>
        </div>
        <div class="eyebrow">Classroom instruction board</div>
        <h1>Clear instructions.<br /><em>Confident learners.</em></h1>
        <p class="lead">Show the next step, set the volume expectation and move through routines — all from one calm board that works offline and keeps every word on your computer.</p>
        <div class="chips">
          <div class="chip chip--teal">Free &amp; open source</div>
          <div class="chip">Local-only saves</div>
          <div class="chip">English · 中文</div>
          <div class="chip">Windows · macOS · Linux</div>
        </div>
        <div class="url">purysho.github.io/Signal</div>
      </div>
      <div class="stack">
        <div class="shot shot--back"><img src="data:image/png;base64,${library}" alt="" /></div>
        <div class="shot shot--front"><img src="data:image/png;base64,${stage}" alt="" /></div>
        <div class="caption">Real screens from the built app · v1.0.0</div>
      </div>
    </div>
  </div>
</body>
</html>`;

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.screenshot({ path: OUT, type: 'png' });
await browser.close();
console.log('Wrote marketing/hero.png (1600×900)');
