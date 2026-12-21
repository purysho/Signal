import { artifactDownloadUrl, DESKTOP_ARTIFACTS, DESKTOP_RELEASE_PUBLISHED } from '../domain/release';
import type { Locale } from '../domain/types';
import { translate } from '../locales';

function PlatformGlyph({ platform, asset }: { platform: string; asset: string }) {
  if (platform === 'windows') {
    return (
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M2 4.2l7-1v6.3H2V4.2Zm8-1.2l8-1.2v7.7h-8V3Zm-8 7.5h7v6.3l-7-1V10.5Zm8 0h8v7.7l-8-1.2V10.5Z" fill="currentColor" />
      </svg>
    );
  }
  if (platform === 'macos') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.7-1.8-3.3-1.8-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3 .7 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-3-3.6ZM14 5.8c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.8 1 .1 2-.5 2.7-1.2Z" fill="currentColor" />
      </svg>
    );
  }
  if (platform === 'linux' && !asset.endsWith('.deb')) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2c-2.5 0-4 2-4 4.5 0 1.8-.5 2.8-1.5 4.2C5.2 12.5 4 14.6 4 17c0 2.2 1.7 4 4.5 4 1.2 0 2.2-.4 3.5-.4s2.3.4 3.5.4c2.8 0 4.5-1.8 4.5-4 0-2.4-1.2-4.5-2.5-6.3-1-1.4-1.5-2.4-1.5-4.2C16 4 14.5 2 12 2Zm-2.7 16.2c-1.4 0-2.5-.7-2.5-1.6 0-.8.8-1.3 2-1.3 1.1 0 2.2.5 3.2.5s2.1-.5 3.2-.5c1.2 0 2 .5 2 1.3 0 .9-1.1 1.6-2.5 1.6-.8 0-1.6-.4-2.7-.4-1.1 0-1.9.4-2.7.4Zm.2-7.7c-.5 0-.9-.6-.9-1.3s.4-1.3.9-1.3.9.6.9 1.3-.4 1.3-.9 1.3Zm5 0c-.5 0-.9-.6-.9-1.3s.4-1.3.9-1.3.9.6.9 1.3-.4 1.3-.9 1.3Z" fill="currentColor" />
      </svg>
    );
  }
  if (platform === 'linux') {
    // Debian: open diamond-like swirl
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5c3.5 0 6 2 6 4.8 0 1.4-1 2.4-2.2 2.4-1 0-1.7-.6-1.7-1.5 0-.8.6-1.2.6-2 0-1.1-1.2-1.9-2.7-1.9-3.2 0-5.5 2.9-5.5 6.3 0 3.1 2.2 5.1 5.6 5.1 1.8 0 3.5-.5 4.7-1.1l-1 2.2c-1.3.5-2.7.8-4.2.8-4.7 0-8.1-2.9-8.1-7.2 0-4.7 3.5-7.9 8.5-7.9Z" fill="currentColor" />
        <path d="M7 20.4c4.3 1.2 9.7.5 12.5-1.6-2.2.7-5 1-7.7.8-1.7-.1-3.3-.4-4.8-.9v1.7Z" fill="currentColor" opacity=".75" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2L4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-4Zm-1 14l-4-4 1.4-1.4L11 13.2l4.6-4.6L17 10l-6 6Z" fill="currentColor" />
    </svg>
  );
}

export function DownloadsPanel({ locale }: { locale: Locale }) {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  return (
    <section className="downloads-panel" aria-labelledby="downloads-heading">
      <div className="downloads-panel__intro">
        <h3 id="downloads-heading">{t('settings.downloadsTitle')}</h3>
        <p>{t('settings.downloadsBody')}</p>
      </div>
      <div className={`release-note ${DESKTOP_RELEASE_PUBLISHED ? 'release-note--ready' : 'release-note--pending'}`} role="status" data-testid="release-status">
        <span aria-hidden="true">{DESKTOP_RELEASE_PUBLISHED ? '✓' : '◷'}</span>
        {t(DESKTOP_RELEASE_PUBLISHED ? 'settings.downloadsReady' : 'settings.downloadsPending')}
      </div>
      <div className="download-buttons">
        {DESKTOP_ARTIFACTS.map((artifact) => {
          const platformClass =
            artifact.platform === 'macos'
              ? 'download-button--macos'
              : artifact.platform === 'linux'
                ? artifact.asset.endsWith('.deb')
                  ? 'download-button--debian'
                  : 'download-button--appimage'
                : artifact.platform === 'windows'
                  ? 'download-button--windows'
                  : 'download-button--checksums';
          return (
            <a
              key={artifact.asset}
              className={`download-button ${platformClass}`}
              href={artifactDownloadUrl(artifact.asset)}
              target="_blank"
              rel="noreferrer noopener"
              data-artifact={artifact.asset}
            >
              <span className="download-button__platform">
                <PlatformGlyph platform={artifact.platform} asset={artifact.asset} />
              </span>
              <span className="download-button__copy">
                <strong>{t(artifact.badgeKey)}</strong>
                <small>{t(artifact.labelKey)}</small>
              </span>
              <span className="download-button__arrow" aria-hidden="true">↓</span>
            </a>
          );
        })}
      </div>
      <details className="first-launch">
        <summary>{t('settings.firstLaunchTitle')}</summary>
        <p>{t('settings.firstLaunchBody')}</p>
      </details>
    </section>
  );
}
