# Contributing to Signal

Thanks for wanting to help. Signal is a small, deliberately local-only classroom tool, and the most useful contributions keep it that way.

## Before you start

- Open an issue first for anything larger than a typo or a small fix, so the approach can be agreed before you spend time.
- Never include real student, class or teacher data in issues, screenshots, fixtures or pull requests.
- By contributing you agree your work is released under the [MIT Licence](LICENSE).

## Ground rules

- **Local only.** No accounts, backends, analytics, telemetry, CDN assets, runtime AI, microphone access, student tracking or automatic translation. New runtime dependencies need a strong reason.
- **Release first, buttons second.** Do not flip `DESKTOP_RELEASE_PUBLISHED` or claim download links work before a `v*` tag has published the Release.
- **The display is frozen.** Nothing may change the classroom display without an explicit teacher action, and nothing advances on a timer.
- **No silent overwrites.** Persistence must keep compare-and-set saves and the single-writer tab lock.
- **Both languages.** New interface strings go in both English and Simplified Chinese dictionaries in `src/locales/index.ts`. Missing translations fall back with a label; they are never auto-translated at runtime.
- **Selectors and names.** Built-in cards, routines and installer filenames are part of the contract; changing them means updating tests, docs and workflows together.

## Development workflow

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

All five checks must pass. For UI changes, also run the app with `npm run dev` or the built files via `npm run serve:dist`, and check a narrow viewport and keyboard-only use. If you change the layout or visual surface, refresh screenshots with `npm run capture:screenshots` and rebuild the hero with `npm run generate:hero`.

## Pull requests

- Keep each pull request focused and describe what changed and how you verified it.
- Add or update tests for behaviour changes. Browser tests should keep using `exact: true` where a shorter label is a prefix of another.
- Update documentation when you change behaviour, limits, shortcuts or workflows.
- If you hit a release or CI failure that others could hit, add a row to `docs/SHIPPING-PLAYBOOK.md` (Section 13) and promote the lesson into Section 12 without rewriting historic rows.

## Reporting bugs

Open an issue with steps to reproduce, what you expected, what happened, and your browser or desktop version and OS. For security problems follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
