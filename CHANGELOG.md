# Changelog

All notable changes to Signal are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Signal uses [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12 (candidate, pending tag)

First public release. Desktop installers are produced by GitHub Actions from the `v1.0.0` tag; until that Release exists the download links return 404 by design.

### Added

- Card library with 12 bilingual (English / 简体中文) built-in instruction cards, each with an icon and volume expectation (silent, whisper, partner, table, presenter).
- Custom cards with English and Chinese title and instruction, icon picker, optional custom image (PNG/JPEG/WebP up to 5 MB, stored locally as a Blob) and shortcut assignment (1–4).
- Search, volume filter and favourites in the library.
- Routines of up to 30 unique cards, with creation, rename, reordering, Present mode and Previous/Next navigation.
- **Create / upload card** inside Routines: teachers can write their own card and upload an image without leaving a routine; saving appends it as the next step, or selects it as the first card when started from the new-routine panel.
- Download buttons (badges) for all five installers and checksums at the top of the README, alongside the download table.
- Loadable classroom example: two routines and shortcut assignments 1–4.
- Classroom display with a frozen snapshot; live card edits require an explicit **Apply changes**.
- Full-screen stage overlay with keyboard shortcuts (`1`–`4`, `B`, `X`, arrows, `F`, `?`, `Escape`), typing-aware suppression, and a paused restore after reload.
- Read-only projector window over a random-token `BroadcastChannel`, with heartbeat-based staleness warning and single-screen fallback when it closes or is blocked.
- 1920×1080 PNG export with measured text-fit preflight, whole-routine PNG export, and an A4 landscape print/PDF sheet.
- JSON backup export and validated import (merge or replace) with a clear error dialog for malformed or invalid files.
- Local-only IndexedDB persistence with compare-and-set saves, single-writer tab lock with explicit takeover, conflict recovery, and orphaned-image garbage collection.
- English and Simplified Chinese interface, independent display language (English / 中文 / both) and explicit fallback labels instead of automatic translation.
- Versioned service worker for the web build; offline reload after first load.
- Electron desktop shell (sandboxed renderer, context isolation, no Node integration, navigation guard, external links in the default browser) and an unsigned `--smoke` launch check.
- `electron-builder` targets: Windows x64 NSIS installer, macOS arm64 and x64 DMG, Linux x64 AppImage and `.deb`, plus `SHA256SUMS.txt`.
- Explicit accessible names on the card editor’s bilingual title and instruction fields, so assistive tech and tests can target them exactly.
- GitHub Actions workflows for CI, GitHub Pages, and a release-first desktop pipeline (manual dispatch = candidate artifacts only; `v*` tag = published Release).
- Documentation, shipping playbook log, marketing drafts and screenshot/hero capture scripts.

[1.0.0]: https://github.com/purysho/Signal/releases/tag/v1.0.0
