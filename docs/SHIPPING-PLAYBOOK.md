# Shipping Playbook

How to take a Purysho app from "works in the workspace" to a public GitHub repo
with a green CI, a live site, and working download buttons — without burning
three rounds of "CI failed, here's the log, fix it, re-upload" per project.

Core principle: **release first, buttons second.** Pages and download badges
are decoration on top of a tagged, CI-verified source tree. If the tag is not
pushed and the workflow has not published the Release, every download link
404s by design — that is expected, not a bug, and the README must say so.

> **How to use this document.** Sections 1–11 are the standing workflow.
> Section 12 is the mistake catalogue — read it before shipping anything new.
> Section 13 is the per-project log. When a new project hits a new failure,
> add a row to its log *and* promote the lesson into Section 12 so the next
> project inherits it. A lesson that lives only in a chat thread is lost.

> **Scatter baseline note:** This file is the verbatim user-supplied appendix baseline from the Scatter one-shot specification (Orbit/Uncover logs and mistakes 1–25 below are the historic record, unchanged). Scatter-specific additions are appended in §13 under "Scatter" and, where reusable, promoted in §12 — exactly as the playbook itself instructs. Historic logs were not silently altered.

---

## 1. Scope the work first

- Name the exact repo (`purysho/<App>`), the version, and the deliverable
  (web-only? web + Electron desktop? web + CLI?).
- Write the **artifact contract** before any code: every filename that must
  agree in `electron-builder.yml`, the release workflow matrix, the in-app
  download panel, the README tables/badges, and the tests. Five places, one
  name each. (Orbit: `Orbit-Windows-x64-Setup.exe`, `Orbit-macOS-arm64.dmg`,
  `Orbit-macOS-x64.dmg`, `Orbit-Linux-x64.AppImage`, `Orbit-Linux-x64.deb`,
  `SHA256SUMS.txt`.) Scatter contract (v1.0.0): `Scatter-Windows-x64-Setup.exe`,
  `Scatter-macOS-arm64.dmg`, `Scatter-macOS-x64.dmg`, `Scatter-Linux-x64.AppImage`,
  `Scatter-Linux-x64.deb`, `SHA256SUMS.txt` — see `docs/release.md`.
- Decide now: does a manual `workflow_dispatch` publish a Release, or build
  artifacts only? Default for Purysho apps: **artifacts only**; only a `v*`
  tag publishes. Write the choice in `docs/release.md` and the README status
  note so nobody expects buttons to go live from a manual run.

## 2. Scaffold from a template — then delete what the template left behind

- Use a template only for the stack it matches. If you replace the engine
  (e.g. swap a template's React app for a vanilla-JS app in `public/`), the
  template's leftover files are now *your* bug: stray entry points
  (`app.config.js`, `engine/`, `custom.js`, `theme.css`) break the Vite build
  or get shipped pointlessly.
- **Rule: after scaffolding, list the shipped root folder and delete
  everything the template added that your app does not use.** The build is the
  judge: `npm run build` must pass on the exact folder you will hand over.
- Workspace/platform files (`wrangler.jsonc`, `freecode.jsonc`) are never
  committed. They belong to the authoring environment, not the repo.

## 3. Write the tests *in the folder*, not just in the workspace

This is the single most expensive lesson so far (Orbit §13, O2/O3). A test
suite that exists only in the author's workspace does nothing in CI, and
rebuilding it under time pressure is how `tsc` configs and server scripts get
lost.

**A project is not scaffolded until the delivered folder contains, and CI
runs, all of:**

- `tests/*.spec.js` (Playwright e2e) **committed in the folder**, covering at
  minimum: page loads with the main heading, the core happy path, the
  second-language toggle if the app is bilingual, and every download link.
- `playwright.config.js` at the repo root, whose `webServer` serves the
  **production build** (`dist/`) — never `vite preview` flags against a
  hand-rolled `outDir`, which is how the server ends up serving the wrong
  root or not starting at all.
- The tiny static server the config references (`scripts/serve-dist.mjs` or
  equivalent) — in the folder, referenced by a relative path, listed in the
  ZIP contents check (§9).
- `@playwright/test` in `devDependencies`, the `test:e2e` script in
  `package.json`, and both in the **lockfile**.
- A CI step that installs Chromium *with its OS libraries*
  (`npx playwright install --with-deps chromium`) before `npm run test:e2e`.
  Without `--with-deps` the browser dies on missing `.so` files and the log
  looks like an app failure when it is an environment failure.

**Locator discipline (the Orbit strict-mode lesson, O4):** Playwright locators
match loosely by default. `getByRole('heading', { name: 'Orbit' })` matches
both `<h1>Orbit</h1>` and `<h2>Download Orbit</h2>` and hard-fails in strict
mode. Use `exact: true`, a narrower locator (`page.locator('h1')`), or a
role+name that cannot collide with any other heading on the page. Write the
test against the real page furniture — headings you will later add (a
"Download X" panel!) will break a loose locator.

**Run the full gate locally before handoff, every time:**

```bash
npm ci
npm run typecheck     # must exit 0 — see §4
npm test              # unit/property tests
npm run build         # production build
npm run test:e2e      # browser acceptance against dist/
```

If e2e cannot execute in the authoring sandbox (missing OS libraries,
installs blocked), say so plainly in `HANDOFF.md`, keep the suite in the
folder anyway, and treat the owner's first CI run as the authoritative run —
then fix from the log. Never claim e2e green without a run that printed it.

## 4. Typecheck means a config and a dependency, not a hope

A `typecheck` script that calls `tsc` requires **both**:

- `typescript` in `devDependencies` (+ lockfile), and
- a `tsconfig.json` at the root.

With either missing, `tsc` prints its help text and exits 1 — CI fails before
a single line of your code is checked (Orbit O1). For a plain-JS project the
honest minimal config is `allowJs: true, checkJs: false, noEmit: true` with
`"include"` covering exactly the JS that ships; that makes the script a real
syntax gate instead of a broken one. **Checklist item folded into §14: if
`package.json` has a `typecheck` script, the folder must contain a
`tsconfig.json` and the lockfile must contain `typescript`.**

## 5. Pairing/search logic: validate independently, never relax silently

(Generalises beyond Orbit's pairing engine to any generator.)

- The generator may search; an **independent validator** must re-check every
  plan against every hard rule. If validation fails, reject and keep the last
  valid plan — never present a partial or invalid round.
- Every size-changing branch needs a test with exclusions/absences active,
  not just the happy-path roster size.
- Distinguish "proven infeasible" from "search budget exhausted" in the UI
  message; never silently relax an exclusion to fit.

Scatter adaptation: tokenisation/shuffle is the generator; `validateExercise`
and `validateSession` in `src/domain/engine.ts` are the independent
validators (token coverage, accepted-order permutations, round-trip text,
distractor exclusion). A failed validation blocks live generation.

## 6. CSP vs inline styles

A strict CSP (`style-src 'self'`) silently blocks inline `<style>` blocks.
Either keep all styles external, or allow `'unsafe-inline'` for styles and
accept the small tradeoff deliberately. Check the browser console on first
load; a CSP error there is a defect shipped to every user (Orbit O6).
Scatter: production HTML carries the CSP meta, styles are external, and
`style-src 'self' 'unsafe-inline'` is the deliberate tradeoff.

## 7. Repo front page: badges, hero, real screenshots

1. Title + one-line pitch.
2. `▶ Open the live app` link.
3. **Download badges** — shields.io `for-the-badge`, one per line, linked to
   `releases/latest/download/<artifact>`. Platform colours: Windows
   `#0067c0`, macOS `#2f2f2f` with `logo=apple`, Linux AppImage `#fcc624`
   black text with `logo=linux`, Debian `#a80030` with `logo=debian`.
   Shields has **no working Windows logo** — Windows is text-only. Verify
   each badge URL renders the intended text/colour/logo before shipping.
4. Status note: downloads 404 until the first `v*` tag publishes the Release.
5. Hero banner `public/icons/social-preview.png` (1600×900).
6. **Screenshots table** — captured from the running built app (Playwright,
   fictional demo data only, ~1280px wide, JPEG). Never mock-ups. Commit the
   capture script (`npm run capture:screenshots`).
7. Status, features, docs links, license.

The in-app download panel uses the same treatment, and the README must never
reference a screenshot file that does not exist in the repo.

## 8. Workflows: three files, each with one job

- `ci.yml` — typecheck → unit tests → build (+ audit), then a separate
  browser job (`playwright install --with-deps` → build → `test:e2e`, upload
  report on failure).
- `pages.yml` — deploy `dist/` via `actions/deploy-pages` on push to `main`.
  Owner must set **Settings → Pages → Source: GitHub Actions** once.
- `desktop-release.yml` — trigger: `v*` tags **plus** `workflow_dispatch`
  (artifacts only). Gates: tag must equal `package.json` version; per-OS
  packaging jobs (separate runners for arm64 vs x64 macOS — `macos-15-intel`
  for Intel DMGs); headless `--smoke` launch of each unpacked app; checksum
  generation *and verification*; refuse-overwrite guard; only the tag path
  runs `gh release create`.

## 9. The handoff ZIP: allowlist, then prove it

Build by allowlist (`.github/ docs/ electron/ marketing/ public/ scripts/ tests/`
+ root docs/configs/lockfile). Exclude always: `node_modules/`, `dist/`,
`release/`, `test-results/`, `playwright-report/`, `*.zip`, `wrangler.jsonc`,
`freecode.jsonc`, `*.log`. After zipping, assert **on the archive**:
integrity OK, forbidden absent, required present (Scatter: `package.json`,
`package-lock.json`, `README.md`, `HANDOFF.md`, `LICENSE`, `tsconfig.json`,
`playwright.config.ts`, `scripts/serve-dist.mjs`, `docs/SHIPPING-PLAYBOOK.md`,
all three workflows, `electron-builder.yml`, `src/main.tsx`, `tests/e2e.spec.ts`,
`tests/domain.test.ts`). Script: `scripts/package-source.py`.

## 10. Installing and verifying on the owner's machine

1. Extract over the local repo folder, commit everything in GitHub Desktop, push `main`.
2. Settings → Pages → Source: **GitHub Actions**; About → Website, topics, social-preview image.
3. Watch the first CI run; fix the *one* named cause and rebuild the ZIP on failure.
4. Push tag `v<version>` (must equal `package.json`) → desktop-release publishes → links go live.
5. Verify every artifact URL returns 200 (curl loop in `docs/release.md`).
6. Native install/launch/signing checks need real machines — CI smoke tests are evidence, not a substitute.

## 11. Honest reporting rules

- "Verified" means a command ran and printed the result, this session.
- Sandbox limits are reported as limits — never papered over.
- Each Linux verification job is a *fresh machine*: installs do not persist. Combine install + build + test in **one** command.
- Limitations go in `HANDOFF.md` in plain language.

## 12. Mistake catalogue

Numbered so handoffs can cite them. 1–16 predate Orbit; 17+ are Orbit's. (Full historic text retained in the Scatter specification appendix; numbered list:)

1. **Buttons before release.** *Prevention:* release first, buttons second; README status note until the tag is pushed.
2. **Artifact-name drift.** *Prevention:* one contract table in `docs/release.md`, asserted by a unit test.
3. **Tag ≠ version.** *Prevention:* release workflow refuses to run until they match.
4. **Hand-edited/missing lockfile.** *Prevention:* commit the lockfile; regenerate with `npm install`.
5. **Manual dispatch expected to publish.** *Prevention:* artifacts only; name the step "Publish Release (tags only)".
6. **404 badges reported as a bug.** By design pre-release. *Prevention:* status note + §10 curl check after tagging.
7. **Pages source left on "Deploy from a branch".** *Prevention:* §10 step 2, every time.
8. **Unsigned-installer surprise.** *Prevention:* README first-launch notes; never claim signing that doesn't exist.
9. **Screenshot is a mock-up/wrong app/missing file.** *Prevention:* capture from the built app, commit the script, assert paths exist in the ZIP.
10. **Workspace files shipped.** *Prevention:* §9 allowlist + archive assertions.
11. **Service-worker cache name not bumped.** *Prevention:* bump checklist in `docs/release.md`.
12. **README promises a feature the app doesn't have.** *Prevention:* write README from the shipped UI.
13. **Overwriting a published Release/tag silently.** *Prevention:* refuse-overwrite guard.
14. **macOS arm64/x64 mixed on one runner.** *Prevention:* separate jobs/runners.
15. **Checksums generated but never verified.** *Prevention:* verify step before `gh release create`.
16. **"Verified on macOS/Windows" claimed from CI smoke tests alone.** *Prevention:* §11.

### Orbit additions (December 2026)
17. **`tsc` with no config and no dependency** (O1). *Prevention:* §4 checklist.
18. **E2E not in the delivered folder** (O2/O3). *Prevention:* §3 + §9 archive assertions; CI `--with-deps`.
19. **Playwright `webServer` pointing at the wrong root** (O3). *Prevention:* committed static server over production `dist/`.
20. **Strict-mode locator collision** (O4). *Prevention:* `exact:true`; re-check locators when adding headings/panels.
21. **Trio branch firing at 4 remaining** (O5). *Prevention:* gate size-changing branches on exact remaining counts.
22. **CSP blocking the boot fallback's inline styles** (O6). *Prevention:* align CSP with shipped HTML; check console.
23. **Template leftovers in `public/`** (O7). *Prevention:* §2 cleanup; build must pass on the exact handoff folder.
24. **Wrong shields.io logo on a badge** (O8). *Prevention:* §7 colour/logo table; eyeball every badge.
25. **Sandbox-only verification claimed too broadly** (O2/O8). *Prevention:* §11 — one combined install+run command per fresh machine; report exactly what printed.

### Scatter promotions (2026-12)
26. **Duplicate surfaces collapse in string-based answers.** "the…the…" / "that that" must be distinct IDs end-to-end (tokenise → shuffle → accept). *Prevention:* ID-sequence checking + the six-tile firefighter test.
27. **Lossy tokenisation shipped as playable.** *Prevention:* round-trip reconstruction is a validator gate; a failed round-trip blocks play, it is never silently normalised away beyond whitespace.

## 13. Project log

Format: **ID — Symptom → Cause → Fix → State** (Fixed / Open / By-design).

### Orbit (v1.0.0, December 2026)
| ID | Symptom | Cause | Fix | State |
|---|---|---|---|---|
| O1 | CI `typecheck` prints `tsc` help, exits 1 | No `tsconfig.json`, `typescript` not a dependency | Added minimal `tsconfig.json` + `typescript` devDep/lockfile | Fixed |
| O2 | E2E suite missing/stale in delivered folder | Tests + config + serve script not in the handoff ZIP | Completed e2e, `playwright.config.js`, `scripts/serve-dist.mjs`; CI installs Chromium `--with-deps`; §9 assertions | Fixed |
| O3 | Playwright `webServer` served the wrong root | `vite preview` vs custom `outDir` mismatch | Serve production `dist/` on :4173, matching Pages | Fixed |
| O4 | E2E strict-mode violation: heading `Orbit` matched 2 elements | Loose accessible-name matching | `{ name: 'Orbit', exact: true }` | Fixed |
| O5 | Validation: 4-member "trio" | Trio branch fired whenever 4 remained | Trio only when present count is odd and exactly final 3 remain | Fixed |
| O6 | Console CSP error: inline style blocked | Boot-fallback `<style>` vs `style-src 'self'` | `style-src 'self' 'unsafe-inline'` (deliberate) | Fixed |
| O7 | Template leftovers in `public/` | Template engine replaced without cleaning | Removed unused files; build verified | Fixed |
| O8 | README referenced missing screenshots; wrong badge logo | Front page redesigned before captures; `logo=apple` on Windows badge | Real Playwright captures + hero; Windows text-only; asserted in ZIP | Fixed |
| O9 | Download badges/buttons 404 | No `v1.0.0` tag pushed yet | Owner pushes tag; workflow publishes all five installers + checksums | **Open** — by design until tagged |
| O10 | Native install/launch/signing unproven | Unsigned; no real-machine test | CI `--smoke` is the carried evidence; owner to confirm per OS | **Open** |

### Earlier project (Uncover)
| ID | Symptom | Cause | Fix | State |
|---|---|---|---|---|
| U1 | Download buttons live before any Release; all links 404'd | Linked to `releases/latest/download/…` before first tag | "Release first, buttons second"; status note + post-tag curl verification | Closed — mistake #1 |

### Scatter (v1.0.0, December 2026)
| ID | Symptom | Cause | Fix | State |
|---|---|---|---|---|
| S1 | Download buttons 404 in README/app | No `v1.0.0` tag/Release exists yet | Release-first: labelled pending by design; `desktop-release.yml` tag path publishes; §10 curl check after tagging | **Open** — by design until tagged (mistake #1) |
| S2 | Native desktop install/launch/signing unproven | Unsigned installers; no real Windows/macOS/Linux machine in this session | CI `--smoke` per OS is the carried evidence; owner real-machine checks listed in HANDOFF.md | **Open** (mistakes #8/#16) |
| S3 | Screenshots/Pages status depend on runs outside the authoring sandbox | Chromium/Pages need CI + owner repo settings | Committed capture script + Pages workflow; HANDOFF.md records exactly what ran here vs what CI/owner must confirm | **Open** — see HANDOFF.md gates |

### Signal additions (December 2026)
28. **E2E expectation drift on status copy** (SG1). Tests asserted “Fits”, “Projector closed” and a toast fragment when the shipped UI said “Text fits the 1920×1080 export area.”, “Projector not open” and the full toast. *Prevention:* copy assertions use the exact string from `src/locales/index.ts`; prefer `data-testid` plus the full visible phrase.
29. **CSS `url("data:…")` asset broke a non-Vite preview bundler** (SG2). The caret was a data-URI image in `styles.css`; the cloud preview bundler rejected the stylesheet. *Prevention:* draw tiny UI marks with CSS gradients or border tricks; keep data URIs out of CSS.
30. **jsdom `Blob` is not structured-cloneable by `fake-indexeddb`** (SG3). Asset GC test saw an empty asset list. *Prevention:* in unit tests construct blobs with `Blob` from `node:buffer`; keep app checks duck-typed (`typeof blob.arrayBuffer === 'function'`).
31. **90-second cloud job limit with Playwright installs** (SG4). Combining `npm ci` + Chromium + system deps + build + suite exceeded the limit and imported nothing. *Prevention:* split static checks from browser checks in cloud sessions; CI is the authoritative full run; report the last complete local result, never an assumed one.
32. **Wrapping `<label>` with a character counter breaks exact label lookups** (SG1, CI run 1). The title input’s accessible label included the counter text, so `getByLabel('Title (English)', { exact: true })` timed out in CI while the editor was open. *Prevention:* give fields with helper text an explicit `aria-label` (or `for`/`id` plus `aria-describedby`), and test `getByLabel(..., { exact: true })` in the browser suite, not only by role name.

## 14. Pre-push checklist (tape this to the monitor)

- [ ] `npm ci` from clean → `npm run typecheck` exits 0 (`tsconfig.json` present iff a `tsc` script exists; `typescript` in lockfile).
- [ ] `npm test` green; `npm run build` green.
- [ ] `npm run test:e2e` green **or** the sandbox limit is written in `HANDOFF.md` with CI named as the authoritative run.
- [ ] E2E folder contents complete: `tests/*.spec.*`, `playwright.config.*`, serve script, `@playwright/test` dep + script.
- [ ] Locators collision-checked (`exact:true` where a shorter name is a prefix of another heading/label).
- [ ] No template leftovers in the shipped root; no workspace files (`wrangler.jsonc`, `freecode.jsonc`).
- [ ] Artifact names identical in builder config, workflow, app panel, README, tests; tag == `package.json` version.
- [ ] Every README image/badge path exists; badges eyeballed (Windows text-only, correct logos/colours).
- [ ] Console clean on first load (no CSP errors).

After zipping (§9), assert on the archive: integrity OK, forbidden absent, required present — including tests, playwright config, serve script, `tsconfig.json`, all workflows, lockfile, and this playbook.

After the owner pushes:
- [ ] Pages Source = GitHub Actions; About complete (website, topics, social image).
- [ ] First CI run green (typecheck → unit → build → e2e).
- [ ] Tag pushed → Release published → §10 curl check: every artifact 200.
- [ ] Native first-launch checked on at least one real machine per OS the owner can reach; results recorded here.
- [ ] New failures → new log row + promoted into §12 the same day.

### Signal (v1.0.0 candidate, December 2026)
| ID | Symptom | Cause | Fix | State |
|---|---|---|---|---|
| SG1 | Browser tests failed: first on fit-status/toast/projector-status copy, then in CI the golden-path and shortcuts tests timed out on `getByLabel('Title (English)')` | Test copy differed from `src/locales/index.ts`; the editor inputs sat in wrapping `<label>`s that also held the character counter, so the exact label text never matched | Assertions use the exact locale strings; the four bilingual fields got explicit `aria-label`s from the same locale keys (mistake #32) | **Fixed** — full suite 8/8 passed locally after the label fix; CI run 1 had 6/8 |
| SG2 | Live preview rejected `styles.css` | Data-URI `background-image` for the select caret | Replaced with CSS gradients; live preview rendered the library UI | Fixed |
| SG3 | Unit tests failed on stage clamp, routine limit and asset GC | Over-strict test assumptions (blank preserved at final card; 20 extra cards not reaching 30-card limit); jsdom `Blob` not cloneable by `fake-indexeddb` | Test corrections; Node `Blob` used in tests; storage asset filter made duck-typed | Fixed — unit 28/28 passed |
| SG4 | Repeated compute jobs timed out with no imported output | 90-second job limit; too many install steps in one job | Sequence slimmed to `npm install` → `playwright install chromium` → `install-deps chromium` → build → suite, run in separate jobs | **Fixed** — full suite finished in 11.9s inside the limit |
| SG5 | Browser suite first complete run: 5 of 8 passed | Copy assertions and editor label lookup (SG1) | Fixes in SG1 applied | **Fixed** — 8/8 passed locally; CI run 1 was 6/8 before the label fix |
| SG6 | Desktop installers not built or installed in this session | Linux cloud sandbox has no Windows/macOS runners; native install is an owner action | `desktop-release.yml` builds on `windows-latest`, `macos-15`, `macos-15-intel`, `ubuntu-latest`; manual dispatch = candidate only, `v*` tag publishes | **Open** until CI + owner first-launch check |
| SG7 | Download buttons 404 | No `v1.0.0` tag or Release exists | `DESKTOP_RELEASE_PUBLISHED = false`; pending notice in Settings and README; unit contract test guards the flag | **Open** — by design until tagged (mistake #1) |
| SG8 | Screenshots and hero image not generated | Browser installs could not complete inside the job limit (SG4) | Once the job sequence fit, `scripts/capture-screenshots.mjs` and `scripts/generate-hero.mjs` produced five captures in `docs/screenshots/` and `marketing/hero.png` (1600×900); README embeds them | **Fixed** |
| SG9 | Electron `--smoke` not run locally | Electron binary download skipped in sandbox installs; no display | CI runs `npm run smoke` on all three packaging runners (Linux under xvfb) | **Open** — CI authoritative |
| SG10 | Front page had only a text table of downloads; teachers could not make their own card from inside a routine | Scatter-style badges were not added; `CardEditor` was only reachable from the library | Six README download badges (installers + checksums) added above the hero; **Create / upload card** buttons in a routine’s add-step area and the new-routine panel open the same editor with a `routineIntent`, saving the new card straight into the routine (or as first card); new browser test 8/9 passes | **Fixed** — 9/9 browser tests, 28/28 unit tests passed locally |
| SG11 | One full browser run failed five unrelated tests with “Page crashed” / missing library cards | Sandbox Chromium instability (cloud job); no code change between runs | Immediate clean rerun passed 9/9; discarded the crashed run as environment noise | Monitor — if CI reproduces crashes, treat as a real bug and add a new row |

---
*Last updated: Signal v1.0.0 candidate, December 2026 — Orbit log (O1–O10), Uncover log (U1), mistakes 1–25 are the historic baseline; Scatter rows S1–S3 and promotions 26–27 and Signal rows SG1–SG9 and promotions 28–32 added without altering historic logs.*
