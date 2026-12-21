# Privacy

Signal is built so that a teacher’s classroom content never leaves the teacher’s computer unless the teacher deliberately exports it.

## What Signal stores, and where

| Data | Where it lives | Notes |
| --- | --- | --- |
| Cards, routines, shortcuts, display state, interface language | IndexedDB database `signal-classroom` on this device (browser profile or Electron app data folder) | Plain text fields and IDs. Not encrypted. |
| Custom images | IndexedDB `assets` store in the same database | Stored as local `Blob`s; downscaled to at most 1024 px edge. |
| Backup files you export | Your Downloads folder | Plain JSON with embedded base64 images. Treat like any other school document. |

There is no server-side database, account, cloud sync or backup. Nothing about your cards is transmitted anywhere.

## What Signal does not do

- No accounts, sign-in, email or student records.
- No analytics, telemetry, crash reporting, advertising, tracking pixels or third-party scripts.
- No CDN-hosted fonts, icons or libraries; every asset is bundled.
- No runtime AI and no automatic translation. Missing Chinese or English copy is shown as a labelled fallback.
- No microphone access and no speech monitoring.
- No student tracking or behaviour logging.
- No network requests at runtime. The only remote URLs in the interface are ordinary links (GitHub source and Release downloads) that open only when clicked. The browser test *First load* fails if any request leaves the app origin.

## When data leaves the device

Only when you choose to:

1. **Export backup** in Settings downloads a JSON file to your computer.
2. **Export PNG**, **Export routine PNGs** or **Print / PDF** saves files or opens the print dialog locally.
3. A typed card or routine is shown on a projector through the separate display window, which runs on the same computer and exchanges only public frame data over a local `BroadcastChannel`.
4. Clicking a GitHub or Release link opens github.com in your browser; normal GitHub privacy terms apply to that visit.

Signal does not upload those files anywhere.

## Browser versus desktop

- **Web app** (https://purysho.github.io/Signal/): data lives in that browser profile’s IndexedDB for that origin. Clearing site data, using private browsing, or a different browser/computer means an empty board. After the first load, a service worker caches the app shell so it runs offline; the cache holds app files only, not your cards, and is separate from IndexedDB.
- **Desktop app**: data lives in the Electron app’s local profile on that computer. It does not depend on any browser and is not shared with the web app. Backups move content between the two.

## Limits and honest caveats

- Local storage is **not encrypted**. Anyone who can use your computer profile, or read its disk, can read Signal’s data. Use your operating system’s account and disk encryption if that matters.
- Anyone using the projector window or full-screen display can see whatever is on the display — that is its purpose.
- Backups are not encrypted either; store them like any other classroom file.
- Installers are unsigned. Download them only from the official Release, and verify `SHA256SUMS.txt`.
- Browser storage can be evicted under disk pressure. Export backups regularly.

## Clearing data

Settings → **Clear all data** removes every card edit, custom card, routine, shortcut and image from this device after a confirmation dialog. It cannot be undone. Clearing site data for purysho.github.io in the browser has the same effect. Uninstalling the desktop app does **not** delete its app data (`deleteAppDataOnUninstall: false`), so export a backup or clear data inside the app first if you want it gone.

## Contact

Questions or a suspected privacy issue: open an issue at https://github.com/purysho/Signal/issues (do not include personal or student data in the report) or follow [SECURITY.md](../SECURITY.md).
