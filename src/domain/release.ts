/**
 * Single source of truth for desktop artifact names. The same six filenames are
 * asserted against electron-builder.yml, the release workflow, README badges
 * and the in-app download panel by tests/domain.test.ts.
 */
export interface DesktopArtifact {
  asset: string;
  labelKey:
    | 'settings.downloadWindows'
    | 'settings.downloadMacArm'
    | 'settings.downloadMacIntel'
    | 'settings.downloadLinuxAppImage'
    | 'settings.downloadLinuxDeb'
    | 'settings.downloadChecksums';
  badgeKey:
    | 'settings.downloadBadgeWindows'
    | 'settings.downloadBadgeMacArm'
    | 'settings.downloadBadgeMacIntel'
    | 'settings.downloadBadgeAppImage'
    | 'settings.downloadBadgeDeb'
    | 'settings.downloadBadgeChecksums';
  platform: 'windows' | 'macos' | 'linux' | 'checksums';
}

export const RELEASE_TAG = 'v1.0.0';
export const REPOSITORY_URL = 'https://github.com/purysho/Signal';
export const LIVE_APP_URL = 'https://purysho.github.io/Signal/';
export const RELEASE_DOWNLOAD_BASE = `${REPOSITORY_URL}/releases/latest/download`;
/** Flip ONLY after the tagged release workflow has published and URLs return 200. */
export const DESKTOP_RELEASE_PUBLISHED = false;

export const DESKTOP_ARTIFACTS: readonly DesktopArtifact[] = [
  { asset: 'Signal-Windows-x64-Setup.exe', labelKey: 'settings.downloadWindows', badgeKey: 'settings.downloadBadgeWindows', platform: 'windows' },
  { asset: 'Signal-macOS-arm64.dmg', labelKey: 'settings.downloadMacArm', badgeKey: 'settings.downloadBadgeMacArm', platform: 'macos' },
  { asset: 'Signal-macOS-x64.dmg', labelKey: 'settings.downloadMacIntel', badgeKey: 'settings.downloadBadgeMacIntel', platform: 'macos' },
  { asset: 'Signal-Linux-x64.AppImage', labelKey: 'settings.downloadLinuxAppImage', badgeKey: 'settings.downloadBadgeAppImage', platform: 'linux' },
  { asset: 'Signal-Linux-x64.deb', labelKey: 'settings.downloadLinuxDeb', badgeKey: 'settings.downloadBadgeDeb', platform: 'linux' },
  { asset: 'SHA256SUMS.txt', labelKey: 'settings.downloadChecksums', badgeKey: 'settings.downloadBadgeChecksums', platform: 'checksums' },
];

export function artifactDownloadUrl(asset: string): string {
  return `${RELEASE_DOWNLOAD_BASE}/${asset}`;
}
