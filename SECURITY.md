# Security

Signal is a local-only classroom app: no backend, no accounts, no analytics and no runtime network requests. That removes whole classes of risk but does not mean there is nothing to report.

## Supported versions

| Version | Supported |
| --- | --- |
| 1.0.x | Yes |
| older | No |

## Reporting a vulnerability

Please do **not** open a public issue for a security problem. Use GitHub’s private vulnerability reporting on https://github.com/purysho/Signal/security/advisories/new if it is enabled, or contact the maintainer through the GitHub profile https://github.com/purysho with a minimal description.

Include what you did, what happened, and the browser or desktop version. Never include real student or teacher data, backups or credentials.

## In scope

- Escaping the sandboxed Electron renderer (Node integration, navigation away from bundled files, opening attacker-controlled content in-app).
- A malicious backup file causing script execution, prototype pollution or writes outside local Signal storage.
- The projector window receiving or exposing teacher content beyond the current public frame (for example through the URL, `localStorage` or another origin).
- Content Security Policy bypasses in the web build.
- Supply-chain issues in committed workflows or dependencies that affect published artifacts.

## Out of scope

- The fact that data is stored unencrypted on the teacher’s own computer profile (documented in [docs/privacy.md](docs/privacy.md)).
- Unsigned installers triggering SmartScreen or Gatekeeper (documented; no certificates are claimed).
- Anyone with access to an unlocked computer or browser profile being able to open Signal and read its data.
- Denial of service by importing a huge file that is rejected by the documented size limit.

## Security measures in the codebase

- Electron: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag: false`, navigation and window-open guards, `devTools` off in packaged builds, single-instance lock, projector window hardened the same way.
- Web: restrictive Content-Security-Policy in `index.html`; no inline scripts; no remote fonts, scripts or images; all requests stay on the app origin (asserted by the first-load browser test).
- Imports: JSON parsed first, structure validated independently, image magic bytes sniffed, MIME and size limits enforced, fresh IDs assigned on merge; nothing is executed.
- Projector: random 144-bit channel token, strict URL fragment pattern, increasing sequence numbers, independent frame validation, no access to storage.
- Dependencies are pinned by `package-lock.json`; `npm ci` is used in every workflow. Installers are built only on GitHub-hosted runners and checksums are generated and verified before publishing.
- No secrets are required to build or run Signal. Workflows use the scoped `GITHUB_TOKEN` only.
