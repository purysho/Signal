import { useRef, type ChangeEvent } from 'react';
import { APP_VERSION, type AppState, type LanguageDisplay, type Locale } from '../domain/types';
import { LIVE_APP_URL, REPOSITORY_URL, RELEASE_TAG } from '../domain/release';
import { formatBytes, totalAssetBytes } from '../lib/assets';
import { translate } from '../locales';
import { DownloadsPanel } from './DownloadsPanel';

interface SettingsViewProps {
  locale: Locale;
  state: AppState;
  saveError: string | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onRetrySave: () => void;
  onExportBackupNow: () => void;
  onExportBackup: () => void;
  backupBusy: boolean;
  onImportFile: (file: File) => void;
  importing: boolean;
  onRequestDemo: () => void;
  onRequestClear: () => void;
  onSetLocale: (locale: Locale) => void;
  onSetLanguage: (language: LanguageDisplay) => void;
  isWriter: boolean;
}

const LANGUAGES: LanguageDisplay[] = ['en', 'zh', 'both'];

export function SettingsView({
  locale,
  state,
  saveError,
  saveStatus,
  onRetrySave,
  onExportBackupNow,
  onExportBackup,
  backupBusy,
  onImportFile,
  importing,
  onRequestDemo,
  onRequestClear,
  onSetLocale,
  onSetLanguage,
  isWriter,
}: SettingsViewProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const importInputRef = useRef<HTMLInputElement>(null);
  const imageBytes = totalAssetBytes(state.assets);

  function handleImportChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onImportFile(file);
  }

  return (
    <section className="view settings-view" aria-labelledby="settings-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">{t('settings.eyebrow')}</p>
          <h1 id="settings-heading">{t('settings.title')}</h1>
          <p className="view-subtitle">{t('settings.subtitle')}</p>
        </div>
      </div>

      {saveError && (
        <div className="notice notice--danger storage-alert" role="alert" data-testid="storage-alert">
          <div>
            <strong>{t('settings.storageErrorTitle')}</strong>
            <p>{t('settings.storageErrorBody')}</p>
            <p className="storage-alert__detail">{saveError}</p>
          </div>
          <div className="storage-alert__actions">
            <button type="button" className="button button--primary button--small" onClick={onRetrySave} disabled={saveStatus === 'saving'}>
              {t('settings.retry')}
            </button>
            <button type="button" className="button button--soft button--small" onClick={onExportBackupNow} disabled={backupBusy}>
              {t('settings.saveBackupNow')}
            </button>
          </div>
        </div>
      )}

      <div className="settings-grid">
        <section className="panel settings-panel" aria-labelledby="settings-language-heading">
          <h2 id="settings-language-heading">{t('settings.languageTitle')}</h2>
          <p className="panel__lead">{t('settings.languageBody')}</p>
          <label className="field">
            <span className="field__label">{t('settings.uiLanguage')}</span>
            <select value={state.settings.locale} onChange={(event) => onSetLocale(event.target.value as Locale)} disabled={!isWriter}>
              <option value="en-GB">English</option>
              <option value="zh-Hans">中文</option>
            </select>
          </label>
          <div className="field">
            <span className="field__label" id="settings-display-language-label">{t('settings.displayLanguage')}</span>
            <div className="segmented segmented--three" role="group" aria-labelledby="settings-display-language-label">
              {LANGUAGES.map((language) => (
                <button
                  key={language}
                  type="button"
                  className={`segmented__button${state.display.language === language ? ' is-active' : ''}`}
                  aria-pressed={state.display.language === language}
                  onClick={() => onSetLanguage(language)}
                  disabled={!isWriter}
                >
                  {t(`stage.lang.${language}` as Parameters<typeof translate>[1])}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel settings-panel" aria-labelledby="settings-data-heading">
          <h2 id="settings-data-heading">{t('settings.dataTitle')}</h2>
          <p className="panel__lead">{t('settings.dataBody')}</p>
          <div className="stat-grid">
            <div className="stat">
              <strong>{state.cards.length}</strong>
              <span>{t('nav.cards')}</span>
            </div>
            <div className="stat">
              <strong>{state.routines.length}</strong>
              <span>{t('nav.routines')}</span>
            </div>
            <div className="stat">
              <strong>{state.assets.length}</strong>
              <span>{t('editor.imageLabel').split('（')[0].split(' (')[0]}</span>
            </div>
            <div className="stat">
              <strong>{formatBytes(imageBytes)}</strong>
              <span>≤ 30 MB</span>
            </div>
          </div>
          <p className="stats-line">{t('settings.stats', { cards: state.cards.length, routines: state.routines.length, assets: state.assets.length, size: formatBytes(imageBytes) })}</p>
        </section>

        <section className="panel settings-panel settings-panel--wide" aria-labelledby="settings-backup-heading">
          <div>
            <h2 id="settings-backup-heading">{t('settings.importExportTitle')}</h2>
            <p className="panel__lead">{t('settings.importExportBody')}</p>
          </div>
          <div className="settings-actions">
            <button type="button" className="button button--primary" onClick={onExportBackup} disabled={backupBusy}>
              {t('settings.exportBackup')}
            </button>
            <input
              ref={importInputRef}
              id="signal-import-file"
              className="sr-only"
              type="file"
              accept="application/json,.json"
              onChange={handleImportChange}
            />
            <button
              type="button"
              className="button button--ink"
              onClick={() => importInputRef.current?.click()}
              disabled={importing || !isWriter}
            >
              {importing ? t('settings.importing') : t('settings.importBackup')}
            </button>
            <button type="button" className="button button--ghost" onClick={onRequestDemo} disabled={!isWriter}>
              {t('settings.demo')}
            </button>
          </div>
        </section>

        <section className="panel settings-panel settings-panel--wide downloads-wrap" aria-labelledby="downloads-heading">
          <DownloadsPanel locale={locale} />
        </section>

        <section className="panel settings-panel" aria-labelledby="settings-about-heading">
          <h2 id="settings-about-heading">{t('settings.aboutTitle')}</h2>
          <p className="about-tagline">{t('settings.aboutTagline')}</p>
          <p className="panel__lead">{t('settings.aboutBody', { version: APP_VERSION })}</p>
          <div className="about-links">
            <a className="text-link" href={REPOSITORY_URL} target="_blank" rel="noreferrer noopener">
              {t('settings.sourceLink')} <span aria-hidden="true">↗</span>
            </a>
            <a className="text-link" href={LIVE_APP_URL} target="_blank" rel="noreferrer noopener">
              {LIVE_APP_URL.replace('https://', '')} <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="muted-small">Release target: {RELEASE_TAG}</p>
        </section>

        <section className="panel settings-panel danger-zone" aria-labelledby="settings-danger-heading">
          <h2 id="settings-danger-heading">{t('settings.sourceTitle')}</h2>
          <p className="panel__lead">{t('settings.sourceBody')}</p>
          <div className="danger-zone__row">
            <span className="muted-small">{t('settings.clearConfirmTitle')}</span>
            <button type="button" className="button button--danger-soft" onClick={onRequestClear} disabled={!isWriter}>
              {t('settings.clearData')}
            </button>
          </div>
        </section>
      </div>
    </section>
  );
}
