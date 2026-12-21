import type { AppState, LanguageDisplay, Locale, PublicFrame, Routine } from '../domain/types';
import { translate } from '../locales';
import type { ProjectorStatus } from '../hooks/useProjector';
import { StageView } from './StageView';
import { Icon } from './Icon';

interface StageTabProps {
  locale: Locale;
  state: AppState;
  liveFrame: PublicFrame | null;
  frameIssues: string[];
  fitStatus: { ok: boolean; message?: string } | null;
  snapshotOutdated: boolean;
  projectorStatus: ProjectorStatus;
  exporting: boolean;
  restoredPaused: boolean;
  routine: Routine | null;
  routineIndex: number;
  isWriter: boolean;
  onLanguage: (language: LanguageDisplay) => void;
  onBlank: () => void;
  onClear: () => void;
  onApply: () => void;
  onExport: () => void;
  onPrint: () => void;
  onOpenProjector: () => void;
  onCloseProjector: () => void;
  onShowCard: (cardId: string) => void;
  onPrev: () => void;
  onNext: () => void;
}

const LANGUAGES: LanguageDisplay[] = ['en', 'zh', 'both'];

export function StageTab({
  locale,
  state,
  liveFrame,
  frameIssues,
  fitStatus,
  snapshotOutdated,
  projectorStatus,
  exporting,
  restoredPaused,
  routine,
  routineIndex,
  isWriter,
  onLanguage,
  onBlank,
  onClear,
  onApply,
  onExport,
  onPrint,
  onOpenProjector,
  onCloseProjector,
  onShowCard,
  onPrev,
  onNext,
}: StageTabProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const snapshot = state.display.cardSnapshot;
  const hasCard = Boolean(snapshot) && !state.display.blank;
  const canNavigate = Boolean(routine) && routineIndex >= 0;
  const shortcutCards = state.shortcuts
    .flatMap((shortcut) => {
      const card = state.cards.find((candidate) => candidate.id === shortcut.cardId);
      return card ? [{ shortcut, card }] : [];
    })
    .sort((a, b) => Number(a.shortcut.key) - Number(b.shortcut.key));

  return (
    <section className="view stage-tab" aria-labelledby="stage-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">{t('stage.eyebrow')}</p>
          <h1 id="stage-heading">{t('stage.title')}</h1>
          <p className="view-subtitle">{t('stage.subtitle')}</p>
        </div>
      </div>

      {restoredPaused && state.stage.active && (
        <div className="notice notice--amber" role="status">
          <span aria-hidden="true">⏸</span> {t('stage.pausedAfterReload')}
        </div>
      )}

      <div className="stage-layout">
        <section className="panel stage-preview-panel" aria-labelledby="stage-preview-heading">
          <div className="panel__head">
            <h2 id="stage-preview-heading">{t('stage.previewTitle')}</h2>
            <div className="stage-status-chips">
              {state.display.blank && <span className="pill pill--warm">{t('stage.blank')}</span>}
              {hasCard && snapshot && (
                <span className="pill pill--live">
                  <Icon iconId="listen" size={14} /> {t('stage.currentCard')}
                </span>
              )}
            </div>
          </div>
          <div className="stage-preview-frame">
            <StageView frame={liveFrame} locale={locale} />
          </div>

          <div className="stage-preview-foot">
            {frameIssues.length > 0 ? (
              <p className="fit-status fit-status--bad" role="alert">
                <span aria-hidden="true">!</span> {frameIssues[0]}
              </p>
            ) : fitStatus ? (
              fitStatus.ok ? (
                <p className="fit-status fit-status--ok" data-testid="fit-status">
                  <span aria-hidden="true">✓</span> {t('stage.fitOk')}
                </p>
              ) : (
                <p className="fit-status fit-status--bad" role="alert" data-testid="fit-status">
                  <span aria-hidden="true">!</span> {t('stage.fitBlocked')} {fitStatus.message}
                </p>
              )
            ) : (
              <p className="fit-status">{t('stage.emptyPreviewBody')}</p>
            )}
          </div>

          {snapshotOutdated && (
            <div className="notice notice--teal stage-apply-notice">
              <span>{t('stage.applyHint')}</span>
              <button type="button" className="button button--primary button--small" onClick={onApply} disabled={!isWriter}>
                {t('stage.applyChanges')}
              </button>
            </div>
          )}
        </section>

        <section className="panel stage-controls" aria-labelledby="stage-controls-heading">
          <h2 id="stage-controls-heading">{t('stage.controlsTitle')}</h2>

          <div className="control-group">
            <span className="control-label" id="display-language-label">{t('stage.languageLabel')}</span>
            <div className="segmented segmented--three" role="group" aria-labelledby="display-language-label">
              {LANGUAGES.map((language) => (
                <button
                  key={language}
                  type="button"
                  className={`segmented__button${state.display.language === language ? ' is-active' : ''}`}
                  aria-pressed={state.display.language === language}
                  onClick={() => onLanguage(language)}
                  disabled={!isWriter}
                >
                  {t(`stage.lang.${language}` as Parameters<typeof translate>[1])}
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">{t('stage.controlsTitle')}</span>
            <div className="stage-action-grid">
              <button type="button" className="stage-action" onClick={onBlank} disabled={!isWriter}>
                <span className="stage-action__icon stage-action__icon--navy" aria-hidden="true">◐</span>
                <span>
                  <strong>{t('stage.blank')}</strong>
                  <small>{t('stage.blankHint')}</small>
                </span>
              </button>
              <button type="button" className="stage-action" onClick={onClear} disabled={!isWriter}>
                <span className="stage-action__icon stage-action__icon--muted" aria-hidden="true">×</span>
                <span>
                  <strong>{t('stage.clear')}</strong>
                  <small>{t('stage.clearHint')}</small>
                </span>
              </button>
              <button
                type="button"
                className="stage-action"
                onClick={onExport}
                disabled={exporting || frameIssues.length > 0 || (!hasCard && !state.display.blank)}
              >
                <span className="stage-action__icon stage-action__icon--teal" aria-hidden="true">↓</span>
                <span>
                  <strong>{state.display.blank ? t('stage.exportNeutralPng') : t('stage.exportPng')}</strong>
                  <small>1920 × 1080</small>
                </span>
              </button>
              <button type="button" className="stage-action" onClick={onPrint} disabled={!hasCard && !state.display.blank}>
                <span className="stage-action__icon stage-action__icon--amber" aria-hidden="true">▤</span>
                <span>
                  <strong>{t('stage.print')}</strong>
                  <small>PDF / A4 landscape</small>
                </span>
              </button>
            </div>
          </div>

          <div className="control-group projector-box">
            <div className="projector-box__head">
              <span className="control-label">{t('stage.projectorTitle')}</span>
              <span className={`pill ${projectorStatus === 'open' ? 'pill--live' : 'pill--neutral'}`} data-testid="projector-status">
                {projectorStatus === 'open' ? t('stage.projectorConnected') : t('stage.projectorClosed')}
              </span>
            </div>
            <p className="control-help">{t('stage.projectorBody')}</p>
            <div className="projector-box__actions">
              {projectorStatus !== 'open' ? (
                <button type="button" className="button button--ink" onClick={onOpenProjector}>
                  <span aria-hidden="true">⧉</span> {t('stage.openProjector')}
                </button>
              ) : (
                <>
                  <button type="button" className="button button--primary" onClick={onOpenProjector}>
                    {t('stage.openProjector')}
                  </button>
                  <button type="button" className="button button--ghost" onClick={onCloseProjector}>
                    {t('stage.closeProjector')}
                  </button>
                </>
              )}
            </div>
            <p className="control-help control-help--strong">
              {projectorStatus === 'open' ? t('stage.dualModeNote') : t('stage.singleModeNote')}
            </p>
          </div>

          <div className="control-group">
            <span className="control-label">{t('stage.showTitle')}</span>
            {shortcutCards.length === 0 ? (
              <p className="control-help">{t('stage.noShortcuts')}</p>
            ) : (
              <div className="quick-show">
                {shortcutCards.map(({ shortcut, card }) => (
                  <button
                    key={shortcut.key}
                    type="button"
                    className="quick-show__button"
                    onClick={() => onShowCard(card.id)}
                    disabled={!isWriter}
                  >
                    <kbd>{shortcut.key}</kbd>
                    <span>{locale === 'zh-Hans' ? card.title.zh || card.title.en : card.title.en || card.title.zh}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {canNavigate && routine && (
            <div className="control-group routine-navigator">
              <div className="routine-navigator__head">
                <span className="control-label">{routine.title}</span>
                <span className="pill pill--neutral">{t('stage.routineStep', { current: routineIndex + 1, total: routine.cardIds.length })}</span>
              </div>
              <div className="routine-navigator__progress" aria-hidden="true">
                {routine.cardIds.map((cardId, index) => (
                  <span key={cardId} className={index <= routineIndex ? 'is-done' : ''} />
                ))}
              </div>
              <div className="routine-navigator__actions">
                <button type="button" className="button button--soft" onClick={onPrev} disabled={!isWriter || routineIndex <= 0}>
                  ← {t('stage.prev')}
                </button>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={onNext}
                  disabled={!isWriter || routineIndex >= routine.cardIds.length - 1}
                >
                  {t('stage.next')} →
                </button>
              </div>
            </div>
          )}

          <p className="control-help stage-keyboard-hint">{t('stage.keyboardHint')}</p>
        </section>
      </div>
    </section>
  );
}
