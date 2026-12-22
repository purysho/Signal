# Signal

**Clear instructions. Confident learners.**

Signal is a free, open-source classroom instruction and routine board by [Purysho](https://github.com/purysho). Show a clear visual instruction — with volume expectations, bilingual English/Chinese copy and reusable routines — and keep every word and image on the teacher’s own device.

- **Web app (works offline after first load):** https://purysho.github.io/Signal/
- **Source:** https://github.com/purysho/Signal
- **Licence:** MIT

<p align="center">
  <a href="https://github.com/purysho/Signal/releases/latest/download/Signal-Windows-x64-Setup.exe"><img src="https://img.shields.io/badge/Windows_x64-Download-1c8a84?style=for-the-badge&labelColor=173047" alt="Download Signal for Windows x64" /></a>
  <a href="https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-arm64.dmg"><img src="https://img.shields.io/badge/macOS_arm64-Download-1c8a84?style=for-the-badge&labelColor=173047" alt="Download Signal for macOS Apple silicon" /></a>
  <a href="https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-x64.dmg"><img src="https://img.shields.io/badge/macOS_x64-Download-1c8a84?style=for-the-badge&labelColor=173047" alt="Download Signal for macOS Intel" /></a>
  <a href="https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.AppImage"><img src="https://img.shields.io/badge/Linux_AppImage-Download-1c8a84?style=for-the-badge&labelColor=173047" alt="Download Signal AppImage for Linux x64" /></a>
  <a href="https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.deb"><img src="https://img.shields.io/badge/Linux_.deb-Download-1c8a84?style=for-the-badge&labelColor=173047" alt="Download Signal .deb for Debian and Ubuntu" /></a>
  <a href="https://github.com/purysho/Signal/releases/latest/download/SHA256SUMS.txt"><img src="https://img.shields.io/badge/SHA256SUMS-Verify-f2b23e?style=for-the-badge&labelColor=173047" alt="Download SHA256SUMS.txt" /></a>
</p>

![Signal hero: the classroom instruction board and its full-screen display](marketing/hero.png)

## Download the desktop app

> **Status: pre-release — release first, buttons second.** The links below point at `releases/latest/download/…` and will return **404 by design** until the `v1.0.0` tag publishes the first GitHub Release. The web app above works now. After tagging, download `SHA256SUMS.txt`, verify, and follow the first-launch notes below.

| Platform | Download |
| --- | --- |
| Windows 10/11 (64-bit) | [Signal-Windows-x64-Setup.exe](https://github.com/purysho/Signal/releases/latest/download/Signal-Windows-x64-Setup.exe) |
| macOS (Apple silicon) | [Signal-macOS-arm64.dmg](https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-arm64.dmg) |
| macOS (Intel) | [Signal-macOS-x64.dmg](https://github.com/purysho/Signal/releases/latest/download/Signal-macOS-x64.dmg) |
| Linux (x64 AppImage) | [Signal-Linux-x64.AppImage](https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.AppImage) |
| Linux (x64 Debian/Ubuntu) | [Signal-Linux-x64.deb](https://github.com/purysho/Signal/releases/latest/download/Signal-Linux-x64.deb) |
| Checksums | [SHA256SUMS.txt](https://github.com/purysho/Signal/releases/latest/download/SHA256SUMS.txt) |

**First launch (installers are unsigned unless a release says otherwise):**

- **Windows:** SmartScreen → *More info* → *Run anyway*. The installer creates Start menu and desktop shortcuts and does not require administrator rights.
- **macOS:** Gatekeeper → right-click (or Control-click) the app → *Open*.
- **Linux AppImage:** `chmod +x Signal-Linux-x64.AppImage`, then run it. The `.deb` installs with `sudo apt install ./Signal-Linux-x64.deb`.
- Never disable security protections globally. If your organisation requires signed software, build from source or ask your IT team.

Native installers are built by GitHub Actions on Windows, macOS and Linux runners (`.github/workflows/desktop-release.yml`). See [HANDOFF.md](HANDOFF.md) for exactly what was verified where.

## What Signal does

- **12 built-in instruction cards** — Listen, Read, Speak, Write, Pair work, Group work, Quiet, Stop, Think, Hands up, Tidy up, Line up — each with English and Chinese copy and a volume expectation.
- **Card library** — search, filter by volume, mark favourites, and create, edit, duplicate or delete your own cards with an icon or a custom image.
- **Routines** — ordered sequences of up to 30 cards (Think · Pair · Share and Tidy up and line up ship as the loadable example), presented with Next/Previous navigation. Inside Routines, **Create / upload card** opens the card editor so a teacher can write their own title and instructions and upload an image; saving puts the new card straight into the routine as its next step (or as the first card of a new routine).
- **Classroom display** — one shared stage view for preview, full-screen overlay, projector window, PNG export and print. It is deliberately frozen: editing a card never changes what is on screen until you press **Apply changes**.
- **Projector window** — opens `display.html` in a separate read-only window. Only validated public frames travel over a random-token `BroadcastChannel`; the URL never contains teacher content, and the window never touches storage.
- **Export** — 1920×1080 PNG of the current card with a measured text-fit check, whole-routine PNG export, and an A4 landscape print/PDF sheet.
- **Shortcuts** — keys `1`–`4` show assigned cards, `B` blanks the screen, `X` clears, arrows move through a routine, `F` toggles fullscreen, `?` opens help. Typing in a field never triggers a shortcut.
- **Keyboard shortcuts** for four cards, editable in the card editor.
- **Backups** — plain JSON export and import with a validation dialog; import can merge or replace.
- **Interface language** — English or Simplified Chinese, separate from the display language (English / 中文 / both). Signal never auto-translates; missing copy is labelled as a fallback.
- **Offline** — the web build registers a versioned service worker; the desktop build has no service worker and loads bundled files directly.
- **Two-tab safety** — only one tab can edit at a time. A second tab opens read-only with an explicit *Take over editing* button; saves use compare-and-set so a newer change is never silently overwritten.

![Card library](docs/screenshots/library.png)

![Classroom display](docs/screenshots/stage.png)

More real captures from the built app: [Display tab](docs/screenshots/display.png) · [Routines](docs/screenshots/routines.png) · [Settings](docs/screenshots/settings.png). Refresh them with `npm run build && npm run capture:screenshots && npm run generate:hero`.

## Privacy: your data stays on your computer

Signal has **no accounts, no backend, no analytics, no telemetry, no CDN fonts and no runtime AI**. Cards, routines, shortcuts, settings and images are stored only in this browser’s or desktop app’s local IndexedDB on the teacher’s computer. Nothing is uploaded anywhere.

Local storage is **not encrypted** — anyone with access to your computer profile can read it. Export a backup before clearing browser data or moving computers. See [docs/privacy.md](docs/privacy.md) for the full statement and instructions for clearing data.

## Development

Requires Node.js 22 and npm.

```bash
npm ci                # install exact dependencies from the lockfile
npm run dev           # local dev server
npm run typecheck     # tsc --noEmit
npm run lint          # eslint
npm test              # Vitest unit suite
npm run build         # web build for /Signal/ (includes dist/sw.js)
npm run test:e2e      # Playwright against the production build on 127.0.0.1:4173
npm run build:desktop # desktop build (relative base, no service worker)
npm run desktop:dist  # electron-builder installers for the current OS
npm run smoke         # Electron --smoke launch check
```

Browser tests use the committed static server (`scripts/serve-dist.mjs`) over the production `dist/`, not the dev server. On a fresh Linux machine run `npx playwright install --with-deps chromium` first.

```bash
npm run capture:screenshots   # refresh docs/screenshots/ from the built app
npm run generate:hero         # rebuild marketing/hero.png (1600×900)
```

## Project docs

- [Architecture](docs/architecture.md) — state, storage, projection and desktop shell
- [Testing](docs/testing.md) — what each suite proves and how to run it
- [Release & artifact contract](docs/release.md) — workflows, tag rules, installers, checksums
- [Privacy](docs/privacy.md) — local-only storage, backup and clearing data
- [Accessibility](docs/accessibility.md) — keyboard, focus, contrast and known limits
- [Shipping Playbook](docs/SHIPPING-PLAYBOOK.md) — Purysho release playbook plus the Signal log
- [Handoff & evidence](HANDOFF.md) — what was verified, what CI must confirm
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

## Licence

MIT © 2026 Oliver Mclennan / Purysho. See [LICENSE](LICENSE).

<!-- purysho-education-collection -->
## Purysho education collection

Explore the [classroom tool catalogue](https://purysho.github.io/#tools) and [developer portfolio](https://github.com/purysho). Consult this repository's licence, release notes and limitations before deployment.
