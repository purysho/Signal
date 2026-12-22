# Release and artifact contract

Core rule: **release first, buttons second.** Pages and download buttons are decoration on top of a tagged, CI-verified source tree. Until the `v1.0.0` tag has been pushed and the release workflow has published the Release, every download link returns **404 by design** and the app says so (`DESKTOP_RELEASE_PUBLISHED = false` in `src/domain/release.ts`).

## Artifact contract

The five installers and the checksum file have exactly these names everywhere — `electron-builder.yml`, `.github/workflows/desktop-release.yml`, `src/domain/release.ts`, the in-app download panel, README and `tests/domain.test.ts`:

| Platform | Runner | Command | Artifact |
| --- | --- | --- | --- |
| Windows 10/11 x64 | `windows-latest` | `npm run desktop:dist -- --win nsis --x64` | `Signal-Windows-x64-Setup.exe` |
| macOS Apple silicon | `macos-15` (arm64) | `npm run desktop:dist -- --mac dmg --arm64` | `Signal-macOS-arm64.dmg` |
| macOS Intel | `macos-15-intel` (x64) | `npm run desktop:dist -- --mac dmg --x64` | `Signal-macOS-x64.dmg` |
| Linux x64 | `ubuntu-latest` | `npm run desktop:dist -- --linux AppImage deb --x64` | `Signal-Linux-x64.AppImage`, `Signal-Linux-x64.deb` |
| Checksums | `ubuntu-latest` (collect job) | `sha256sum … > SHA256SUMS.txt` | `SHA256SUMS.txt` |

The README front page shows a Scatter-style row of six shields.io download badges (five installers plus checksums) above the hero, each linking to the same `releases/latest/download/<artifact>` URLs as the table and the in-app panel. Badges are plain static images with text labels only (no brand logos); they return 404 by design until the Release exists, exactly like the links they wrap. The download table further down remains the text fallback.

All installers are **unsigned**: `mac.identity: null`, `CSC_IDENTITY_AUTO_DISCOVERY=false`, no signing certificates or secrets are stored in the repository. Windows shows SmartScreen (*More info → Run anyway*); macOS requires right-click → Open; the AppImage needs `chmod +x`.

## Workflows

| File | Trigger | What it does |
| --- | --- | --- |
| `.github/workflows/ci.yml` | push to `main`, pull requests, manual | typecheck → lint → unit tests → desktop build → web build → Playwright Chromium → browser suite; uploads the report on failure. |
| `.github/workflows/pages.yml` | push to `main`, manual | typecheck → unit tests → web build for `/Signal/` → asserts `dist/sw.js` → deploys `dist/` to GitHub Pages. Pages source must be **GitHub Actions**, not a branch. |
| `.github/workflows/desktop-release.yml` | `workflow_dispatch` or push of a `v*` tag | verify → package on four native runners → smoke-test Electron → collect → generate and verify checksums → upload candidate bundle; **only on a tag** does it also publish the Release. |

### Release-first behaviour in `desktop-release.yml`

- **Manual dispatch:** builds every installer, writes `SHA256SUMS.txt`, verifies it, and uploads the workflow artifact `signal-desktop-candidate-<run_number>`. It does not create or modify a Release, so the download buttons stay 404 and no half-verified build becomes public.
- **Tag push (`v*`):**
  1. `verify` fails unless the tag equals `v` + `package.json` version.
  2. Each packaging job asserts its expected filename exists.
  3. `collect` fails unless all five installers are present, generates `SHA256SUMS.txt`, and runs `sha256sum -c`.
  4. *Refuse to overwrite an existing Release:* if `gh release view <tag>` succeeds, the job exits 1.
  5. *Publish Release (tags only):* `gh release create <tag> … --verify-tag` with the six files and notes covering install and first-launch steps.
  6. *Post-publish check:* every asset URL must return HTTP 200, otherwise the job fails.

If a tagged run fails after the Release was created, fix forward with a new patch tag (`v1.0.1`); do not delete and re-push the same tag silently. If the Release must be replaced, delete it deliberately in the GitHub UI first.

## Publishing a release (owner steps)

1. Upload the project to `purysho/Signal` (default branch `main`) and confirm the first **CI** run is green.
2. In *Settings → Pages*, set **Source = GitHub Actions**. Run or re-run **Pages**; open https://purysho.github.io/Signal/.
3. Run **Desktop release** via *Run workflow* (manual dispatch). Download the candidate artifact and check the installer starts on each OS you can reach.
4. Push the tag:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   The tag push runs **Desktop release** again and publishes the GitHub Release.
5. Verify the live links (Playbook §10):
   ```bash
   for asset in Signal-Windows-x64-Setup.exe Signal-macOS-arm64.dmg Signal-macOS-x64.dmg \
     Signal-Linux-x64.AppImage Signal-Linux-x64.deb SHA256SUMS.txt; do
     curl -sIL -o /dev/null -w "%{http_code} $asset\n" \
       "https://github.com/purysho/Signal/releases/latest/download/$asset"
   done
   ```
   Every line must print `200`.
6. Only after step 5, set `DESKTOP_RELEASE_PUBLISHED = true` in `src/domain/release.ts`, update the README status note and CHANGELOG, push, and let CI and Pages redeploy. The unit contract test only enforces that this flag is not flipped early; flipping it is a deliberate, separate commit.

## Version bumps

Change all of these together: `package.json` `version`, `APP_VERSION` in `src/domain/types.ts`, `APP_VERSION` in `vite.config.ts`, `RELEASE_TAG` in `src/domain/release.ts`, the test expectations in `tests/domain.test.ts`, and `CHANGELOG.md`. The service-worker cache name is derived from `APP_VERSION`, so bumping it is what forces clients to fetch the new shell (Playbook mistake 11).

## What CI does and does not prove

CI on native runners proves that each installer can be **built**, that Electron loads the bundled app in `--smoke` mode on that runner, and that checksums verify and asset URLs respond. It does **not** prove that SmartScreen/Gatekeeper flows, shortcuts, file associations, data persistence across app updates or audio/display hardware behave on a real teacher’s computer. Record real-machine checks in `HANDOFF.md` and the Playbook log without claiming more than was observed.
