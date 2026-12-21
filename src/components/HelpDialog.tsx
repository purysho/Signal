import type { Locale } from '../domain/types';
import { translate } from '../locales';
import { Modal } from './Modal';

export function HelpDialog({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const keys: [string, Parameters<typeof translate>[1]][] = [
    ['1 – 9', 'help.keyShortcut'],
    ['← / P', 'help.keyPrev'],
    ['→ / N', 'help.keyNext'],
    ['B', 'help.keyBlank'],
    ['X', 'help.keyClear'],
    ['L', 'help.keyLanguage'],
    ['F', 'help.keyFullscreen'],
    ['E', 'help.keyExport'],
    ['?', 'help.keyHelp'],
    ['Esc', 'help.keyEscape'],
  ];
  return (
    <Modal
      title={t('help.title')}
      onClose={onClose}
      closeLabel={t('help.close')}
      size="large"
      footer={
        <button type="button" className="button button--primary" onClick={onClose}>
          {t('help.close')}
        </button>
      }
    >
      <p className="help-intro">{t('help.intro')}</p>

      <section className="help-section">
        <h3>{t('help.guideTitle')}</h3>
        <ol className="help-steps">
          <li>{t('help.step1')}</li>
          <li>{t('help.step2')}</li>
          <li>{t('help.step3')}</li>
        </ol>
      </section>

      <section className="help-section">
        <h3>{t('help.keysTitle')}</h3>
        <dl className="shortcut-list">
          {keys.map(([key, labelKey]) => (
            <div key={key} className="shortcut-row">
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{t(labelKey)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="help-grid">
        <section className="help-section help-card">
          <h3>{t('help.privacyTitle')}</h3>
          <p>{t('help.privacyBody')}</p>
        </section>
        <section className="help-section help-card">
          <h3>{t('help.noMicTitle')}</h3>
          <p>{t('help.noMicBody')}</p>
        </section>
        <section className="help-section help-card">
          <h3>{t('help.textTitle')}</h3>
          <p>{t('help.textBody')}</p>
        </section>
        <section className="help-section help-card">
          <h3>{t('help.shortcutsTitle')}</h3>
          <p>{t('help.shortcutsBody')}</p>
        </section>
        <section className="help-section help-card">
          <h3>{t('help.exportTitle')}</h3>
          <p>{t('help.exportBody')}</p>
        </section>
      </div>
    </Modal>
  );
}
