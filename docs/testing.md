# Testing

Three layers protect Signal: pure unit tests, browser tests against the production build, and CI-only packaging checks. Nothing in the browser suite mocks the app; it drives the built files through `scripts/serve-dist.mjs`, exactly as GitHub Pages serves them under `/Signal/`.

## Commands

```bash
npm run typecheck      # tsc --noEmit (strict)
npm run lint           # ESLint 9, flat config, zero warnings allowed
npm test               # Vitest + jsdom + fake-indexeddb (tests/domain.test.ts)
npm run build          # production web build (also runs tsc)
npx playwright install --with-deps chromium   # once per machine
npm run test:e2e       # Playwright Chromium against dist/ on 127.0.0.1:4173
```

`npm run test:e2e` uses `playwright.config.ts`: one worker, no parallelism, retries only in CI, Chromium at 1440×900, `webServer` = `node scripts/serve-dist.mjs`, `baseURL` = `http://127.0.0.1:4173/Signal/`. It requires a fresh `npm run build` first. The HTML report is written to `playwright-report/` (not committed).

## Unit suite (`tests/domain.test.ts`)

Runs in Node with jsdom and `fake-indexeddb`. Groups and representative assertions:

| Group | Proves |
| --- | --- |
| Built-in content and localisation | 12 built-in cards have non-empty English and Chinese copy and a volume expectation; `localizedBlocks` uses authored copy, labels fallbacks and never translates; built-ins are cloned so edits do not mutate shipped defaults. |
| Display snapshot and stage rules | A shown card stays frozen while the live card is edited; blank, clear and stage exit keep or drop the snapshot as specified; routine navigation clamps at both ends with no timer-driven advance. |
| Cards, routines and shortcuts | 30-card routine limit and duplicate rejection; only shortcuts affected by an assignment move; invalid shortcut assignments refused. |
| Independent validator and export projection | Broken references, duplicate keys and inactive sources are reported by codes; blank/cleared frames project correctly; a missing custom image is reported as `missing_image` and never rendered as a broken image. |
| Storage compare-and-set and image cleanup | Commit succeeds at the expected revision, fails on a stale base revision; unreferenced blobs are garbage-collected only after a successful commit; assets survive when still referenced by a card or the display snapshot. |
| Backup, import validation and merge policy | Backup round-trip; malformed JSON, wrong format, over-limit and broken-reference inputs are rejected with specific codes; merge re-IDs incoming items so existing data is untouched; replace swaps the whole set. |
| Desktop artifact contract | The five installer names and `SHA256SUMS.txt` in `src/domain/release.ts` match `electron-builder.yml`, the release workflow, README and the locale strings; the pending-release flag stays false until the owner flips it after a real Release. |

Storage tests use `fake-indexeddb`; image records use Node’s `Blob` because jsdom’s `Blob` is not structured-cloneable by the fake IndexedDB implementation. That is a test-environment detail, not app behaviour.

## Browser suite (`tests/e2e.spec.ts`)

`tests/setup.ts` is the Vitest setup only; Playwright picks up `*.spec.ts` matching `e2e.spec.ts`.

| # | Test | What it checks |
| --- | --- | --- |
| 1 | First load | Library heading, 12 built-in cards, no read-only banner, Settings shows the *Pending release* notice and exactly six download buttons with the exact Release URLs, and **every network request stays on the app origin** (no third parties). |
| 2 | Golden path | Show *Pair work* → overlay shows English copy and hides the shell from assistive tech → Escape closes → Display preview + “Text fits…” message → edit the live card and save (toast, library updates, display unchanged) → Apply changes updates the display → Export PNG downloads a real file whose header says PNG and whose IHDR is 1920×1080 → reload keeps the applied display. |
| 3 | Shortcuts | Load example (confirm dialog, toast) → `1` shows Listen → `B` blanks → Escape closes → present Think · Pair · Share, step with ArrowRight/ArrowLeft and clamp at the end, `B` blank, `X` clear and exit → `3` then reload restores the active stage paused with the notice → typing `1b?x` in the editor title changes only the field. |
| 4 | Projector | Popup opens from the overlay, validates the token-only URL, shows the card, has empty `localStorage`/`sessionStorage`; overlay yields to the Display tab with status *Projector connected*; switching display language to Both flows through to the popup; closing the popup returns Signal to single-screen mode with the overlay restored. |
| 5 | Two tabs | Second tab opens read-only with the banner and disabled New card; Take over enables the second tab and flips the first to read-only. |
| 6 | Import + language | Locale toggle switches to Chinese and back; importing `{ this is not json` shows the `malformed_json` error dialog, and cancelling leaves the library at 12 cards. |
| 7 | Offline | Service worker controls the page, its cache is populated, then with `context.setOffline(true)` a reload still renders the library and the Display tab; network is restored in `finally`. |
| 8 | Routines: own card | From a routine’s *Create / upload card* button, the editor opens; saving a new card (“Exit ticket”) shows the “Card saved and added to the routine.” toast and appends it to that routine’s steps. *Create / upload a card* in the new-routine panel saves “Warm-up” and selects it as the first card. After reload the routine still contains the new step and the library has 14 cards. |
| 9 | Phone layout | At 390×844 there is no horizontal document overflow in the library or the full-screen overlay, and a card can be shown and exited. |

Selectors follow the Playbook: role/name locators with `exact: true` wherever a short name is a prefix of another label, and stable `data-testid` values for stage, overlay, projector, banners, fit status and release status.

## CI

`.github/workflows/ci.yml` runs on pushes to `main`, pull requests and manual dispatch: `npm ci` → typecheck → lint → unit → desktop build → web build → `npx playwright install --with-deps chromium` → browser suite. On failure it uploads `playwright-report/` and `test-results/`.

`.github/workflows/desktop-release.yml` re-runs typecheck, lint and unit tests before packaging, runs the Electron `--smoke` check on each packaging runner, asserts that each installer exists, then verifies `SHA256SUMS.txt` with `sha256sum -c` and (tags only) checks every asset URL returns HTTP 200 after publishing.

## What tests do not prove

- A green browser suite does not prove an installer works after installation. It runs Chromium, not the packaged Electron app.
- `--smoke` proves the Electron shell can load the bundled `index.html`; it does not click through the UI or test the projector window or IndexedDB inside Electron.
- Native code signing, notarisation and Gatekeeper/SmartScreen behaviour are not tested; installers are unsigned.
- Browser tests run in Chromium only; Firefox and Safari are not in the matrix.
- Real data loss from browser storage eviction or disk failure is not simulated.

Record the results you actually observed in [HANDOFF.md](../HANDOFF.md) and the Playbook log rather than assuming CI has run.
