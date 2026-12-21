import { useState } from 'react';
import type { Locale } from '../domain/types';
import type { ImportPreview, ImportWarningField } from '../lib/transfer';
import { translate, type TranslationKey } from '../locales';
import { Modal } from './Modal';

export type ImportMode = 'merge' | 'replace';

interface ImportDialogProps {
  locale: Locale;
  fileName: string;
  preview: ImportPreview | null;
  error: { code: string; message: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (mode: ImportMode) => void;
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  empty: 'import.errors.empty',
  too_large: 'import.errors.too_large',
  malformed_json: 'import.errors.malformed_json',
  envelope: 'import.errors.envelope',
  format: 'import.errors.format',
  version: 'import.errors.version',
  too_many_assets: 'import.errors.too_many_assets',
  asset_shape: 'import.errors.asset_shape',
  asset_duplicate: 'import.errors.asset_duplicate',
  invalid_document: 'import.errors.invalid_document',
  asset_missing: 'import.errors.asset_missing',
  asset_invalid: 'import.errors.asset_invalid',
  invalid_merge: 'import.errors.invalid_merge',
  invalid_replace: 'import.errors.invalid_replace',
  cards_limit: 'import.errors.cards_limit',
  routines_limit: 'import.errors.routines_limit',
  too_large_file: 'import.errors.too_large',
};

const FIELD_KEYS: Record<ImportWarningField, TranslationKey> = {
  titleEn: 'import.missing.titleEn',
  titleZh: 'import.missing.titleZh',
  instructionEn: 'import.missing.instructionEn',
  instructionZh: 'import.missing.instructionZh',
};

export function ImportDialog({ locale, fileName, preview, error, busy, onCancel, onConfirm }: ImportDialogProps) {
  const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(locale, key, params);
  const [mode, setMode] = useState<ImportMode>('merge');
  const title = error ? t('import.invalidTitle') : t('import.title');

  return (
    <Modal
      title={title}
      onClose={() => {
        if (!busy) onCancel();
      }}
      size="medium"
      closeLabel={t('import.cancel')}
      footer={
        error || !preview ? (
          <button type="button" className="button button--primary" onClick={onCancel} disabled={busy}>
            {t('import.cancel')}
          </button>
        ) : (
          <>
            <button type="button" className="button button--ghost" onClick={onCancel} disabled={busy}>
              {t('import.cancel')}
            </button>
            <button
              type="button"
              className={`button ${mode === 'replace' ? 'button--danger' : 'button--primary'}`}
              onClick={() => onConfirm(mode)}
              disabled={busy}
            >
              {busy ? t('import.checking') : mode === 'replace' ? t('import.confirmReplace') : t('import.confirmMerge')}
            </button>
          </>
        )
      }
    >
      <p className="import-file" data-testid="import-file-name">
        {fileName}
      </p>

      {error ? (
        <div className="notice notice--danger" role="alert" data-testid="import-error" data-error-code={error.code}>
          <span aria-hidden="true">!</span>
          <div>
            <p>{t(ERROR_KEYS[error.code] ?? 'import.errors.generic')}</p>
            {error.message && <p className="import-error-detail">{error.message}</p>}
          </div>
        </div>
      ) : !preview ? (
        <p className="import-loading" role="status">
          <span className="spinner" aria-hidden="true" /> {t('import.checking')}
        </p>
      ) : (
        <>
          <p className="import-summary" data-testid="import-summary">
            {t('import.summary', {
              cards: preview.counts.cards,
              routines: preview.counts.routines,
              shortcuts: preview.counts.shortcuts,
              assets: preview.counts.assets,
            })}
          </p>

          {preview.warnings.length > 0 && (
            <section className="import-warnings" aria-labelledby="import-warnings-heading" data-testid="import-warnings">
              <h3 id="import-warnings-heading">{t('import.warningsTitle', { count: preview.warnings.length })}</h3>
              <p>{t('import.warningsBody')}</p>
              <ul>
                {preview.warnings.map((warning) => (
                  <li key={warning.cardId}>
                    {t('import.missing.card', {
                      title: warning.title,
                      fields: warning.missing.map((field) => t(FIELD_KEYS[field])).join(', '),
                    })}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <fieldset className="import-modes">
            <legend>{t('import.modeLabel')}</legend>
            <label className={`import-mode${mode === 'merge' ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="import-mode"
                value="merge"
                checked={mode === 'merge'}
                onChange={() => setMode('merge')}
                disabled={busy}
              />
              <span>
                <strong>{t('import.modeMerge')}</strong>
                <small>{t('import.modeMergeHint')}</small>
              </span>
            </label>
            <label className={`import-mode import-mode--replace${mode === 'replace' ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="import-mode"
                value="replace"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
                disabled={busy}
              />
              <span>
                <strong>{t('import.modeReplace')}</strong>
                <small>{t('import.modeReplaceHint')}</small>
              </span>
            </label>
          </fieldset>
        </>
      )}
    </Modal>
  );
}
