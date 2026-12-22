import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  MAX_ROUTINE_CARDS,
  MAX_ROUTINE_TITLE_LENGTH,
  MAX_ROUTINES,
  type AppState,
  type Card,
  type Locale,
  type Routine,
} from '../domain/types';
import { translate } from '../locales';
import { Icon } from './Icon';
import { VolumeBadge } from './VolumeBadge';

interface RoutinesViewProps {
  locale: Locale;
  state: AppState;
  selectedRoutineId: string | null;
  onSelectRoutine: (routineId: string | null) => void;
  onCreateRoutine: (title: string, firstCardId: string) => void;
  onRenameRoutine: (routineId: string, title: string) => void;
  onRequestDeleteRoutine: (routineId: string) => void;
  onPresentRoutine: (routineId: string) => void;
  onAddStep: (routineId: string, cardId: string) => void;
  onRemoveStep: (routineId: string, cardId: string) => void;
  onMoveStep: (routineId: string, cardId: string, direction: -1 | 1) => void;
  onShowCard: (cardId: string) => void;
  onExportRoutine: (routineId: string) => void;
  onPrintRoutine: (routineId: string) => void;
  onLoadDemo: () => void;
  /** Opens the card editor for a teacher-made card; null targets the "first card" of a new routine. */
  onCreateCustomCard: (routineId: string | null) => void;
  /** Set after a card is created from the new-routine panel, so the first-card select picks it up. */
  suggestedFirstCardId?: string | null;
  exportProgress: { routineId: string; current: number; total: number } | null;
  isWriter: boolean;
}

function cardName(card: Card, locale: Locale): string {
  if (locale === 'zh-Hans') return card.title.zh || card.title.en;
  return card.title.en || card.title.zh;
}

function stepWord(count: number, locale: Locale): string {
  return count === 1 ? translate(locale, 'routines.stepsOne') : translate(locale, 'routines.stepsMany', { count });
}

interface RoutineDetailProps {
  locale: Locale;
  routine: Routine;
  state: AppState;
  onRenameRoutine: (routineId: string, title: string) => void;
  onRequestDeleteRoutine: (routineId: string) => void;
  onPresentRoutine: (routineId: string) => void;
  onAddStep: (routineId: string, cardId: string) => void;
  onRemoveStep: (routineId: string, cardId: string) => void;
  onMoveStep: (routineId: string, cardId: string, direction: -1 | 1) => void;
  onShowCard: (cardId: string) => void;
  onExportRoutine: (routineId: string) => void;
  onPrintRoutine: (routineId: string) => void;
  onCreateCustomCard: (routineId: string) => void;
  exportProgress: { routineId: string; current: number; total: number } | null;
  isWriter: boolean;
}

function RoutineDetail({
  locale,
  routine,
  state,
  onRenameRoutine,
  onRequestDeleteRoutine,
  onPresentRoutine,
  onAddStep,
  onRemoveStep,
  onMoveStep,
  onShowCard,
  onExportRoutine,
  onPrintRoutine,
  onCreateCustomCard,
  exportProgress,
  isWriter,
}: RoutineDetailProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const [rename, setRename] = useState(routine.title);
  const [addCardId, setAddCardId] = useState('');
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const cardMap = useMemo(() => new Map(state.cards.map((card) => [card.id, card])), [state.cards]);
  const availableCards = useMemo(
    () => state.cards.filter((card) => !routine.cardIds.includes(card.id)),
    [state.cards, routine.cardIds],
  );
  const atLimit = routine.cardIds.length >= MAX_ROUTINE_CARDS;
  const exporting = exportProgress?.routineId === routine.id ? exportProgress : null;

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = rename.trim();
    if (!trimmed || trimmed === routine.title) return;
    onRenameRoutine(routine.id, trimmed);
    setRename(trimmed);
  };

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    if (atLimit) {
      setStepMessage(t('routines.addStepLimit'));
      return;
    }
    const chosen = addCardId || availableCards[0]?.id || '';
    if (!chosen) {
      setStepMessage(t('routines.addStepMissing'));
      return;
    }
    if (routine.cardIds.includes(chosen)) {
      setStepMessage(t('routines.addStepDuplicate'));
      return;
    }
    onAddStep(routine.id, chosen);
    setAddCardId('');
    setStepMessage(null);
  };

  return (
    <section className="routine-detail" aria-label={routine.title}>
      <div className="routine-detail__head">
        <div>
          <p className="eyebrow">{t('routines.selectedLabel')}</p>
          <h2>{routine.title}</h2>
          <p className="routine-detail__count">{stepWord(routine.cardIds.length, locale)}</p>
        </div>
        <button type="button" className="button button--primary button--large" onClick={() => onPresentRoutine(routine.id)} disabled={!isWriter}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
          </svg>
          {t('routines.present')}
        </button>
      </div>

      <div className="routine-detail__toolbar">
        <form className="rename-form" onSubmit={handleRename}>
          <label className="field field--inline">
            <span className="field__label">{t('routines.renameLabel')}</span>
            <input
              type="text"
              value={rename}
              maxLength={MAX_ROUTINE_TITLE_LENGTH}
              onChange={(event) => setRename(event.target.value)}
              disabled={!isWriter}
            />
          </label>
          <button type="submit" className="button button--soft button--small" disabled={!isWriter || !rename.trim() || rename.trim() === routine.title}>
            {t('routines.rename')}
          </button>
        </form>
        <div className="routine-detail__tools">
          <button
            type="button"
            className="button button--soft button--small"
            onClick={() => onExportRoutine(routine.id)}
            disabled={Boolean(exporting)}
          >
            {exporting ? t('routines.exporting', { current: exporting.current, total: exporting.total }) : t('routines.exportPng')}
          </button>
          <button type="button" className="button button--soft button--small" onClick={() => onPrintRoutine(routine.id)}>
            {t('routines.print')}
          </button>
          <button
            type="button"
            className="button button--ghost button--small button--danger-text"
            onClick={() => onRequestDeleteRoutine(routine.id)}
            disabled={!isWriter}
          >
            {t('routines.delete')}
          </button>
        </div>
      </div>

      <div className="routine-detail__steps-head">
        <h3>{t('routines.stepsTitle')}</h3>
        <span className="muted-small">{routine.cardIds.length}/{MAX_ROUTINE_CARDS}</span>
      </div>

      <ol className="routine-steps">
        {routine.cardIds.map((cardId, index) => {
          const card = cardMap.get(cardId);
          if (!card) return null;
          const name = cardName(card, locale);
          const isCurrent =
            state.stage.active &&
            state.stage.source?.type === 'routine' &&
            state.stage.source.routineId === routine.id &&
            state.stage.source.index === index;
          return (
            <li key={cardId} className={`routine-step${isCurrent ? ' routine-step--current' : ''}`} data-card-id={cardId}>
              <div className="routine-step__number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </div>
              <div className="routine-step__icon">
                <Icon iconId={card.iconId} size={26} />
              </div>
              <div className="routine-step__copy">
                <div className="routine-step__title-row">
                  <h4>
                    <span>{card.title.en || card.title.zh}</span>
                    {card.title.zh && card.title.en && <span lang="zh-Hans">{card.title.zh}</span>}
                  </h4>
                  {isCurrent && <span className="pill pill--live">{t('routines.current')}</span>}
                </div>
                <p className="routine-step__instruction" lang="en-GB">{card.instruction.en}</p>
                {card.instruction.zh && (
                  <p className="routine-step__instruction" lang="zh-Hans">{card.instruction.zh}</p>
                )}
                <VolumeBadge volume={card.volume} locale={locale} />
              </div>
              <div className="routine-step__actions">
                <button
                  type="button"
                  className="icon-button icon-button--soft"
                  onClick={() => onShowCard(cardId)}
                  disabled={!isWriter}
                  aria-label={t('routines.showStep', { title: name })}
                  title={t('routines.showStep', { title: name })}
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="icon-button icon-button--soft"
                  onClick={() => onMoveStep(routine.id, cardId, -1)}
                  disabled={!isWriter || index === 0}
                  aria-label={t('routines.moveUp', { title: name })}
                  title={t('routines.moveUp', { title: name })}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 10l4.5-4.5L12.5 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="icon-button icon-button--soft"
                  onClick={() => onMoveStep(routine.id, cardId, 1)}
                  disabled={!isWriter || index === routine.cardIds.length - 1}
                  aria-label={t('routines.moveDown', { title: name })}
                  title={t('routines.moveDown', { title: name })}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 6L8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="icon-button icon-button--soft icon-button--danger"
                  onClick={() => {
                    if (routine.cardIds.length <= 1) {
                      setStepMessage(t('routines.removeLast'));
                      return;
                    }
                    onRemoveStep(routine.id, cardId);
                  }}
                  disabled={!isWriter || routine.cardIds.length <= 1}
                  aria-label={t('routines.removeStep', { title: name })}
                  title={routine.cardIds.length <= 1 ? t('routines.removeLast') : t('routines.removeStep', { title: name })}
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M5 6h10M8 6V4h4v2M6.5 6l.7 10h5.6l.7-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <form className="add-step-form" onSubmit={handleAdd}>
        <label className="field">
          <span className="field__label">{t('routines.addStepLabel')}</span>
          <select
            value={addCardId || availableCards[0]?.id || ''}
            onChange={(event) => {
              setAddCardId(event.target.value);
              setStepMessage(null);
            }}
            disabled={!isWriter || atLimit || availableCards.length === 0}
          >
            {availableCards.length === 0 && <option value="">{t('routines.addStepMissing')}</option>}
            {availableCards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.title.en || card.title.zh} / {card.title.zh || card.title.en}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="button button--ink" disabled={!isWriter || atLimit || availableCards.length === 0}>
          {t('routines.addStep')}
        </button>
        <button
          type="button"
          className="button button--soft"
          onClick={() => onCreateCustomCard(routine.id)}
          disabled={!isWriter || atLimit}
        >
          {t('routines.newCardForStep')}
        </button>
      </form>
      <p className="field__hint">{t('routines.newCardHint')}</p>
      <div aria-live="polite" className="routine-message">
        {stepMessage && <p className="field__warning">{stepMessage}</p>}
        {exporting && <p className="field__hint">{t('routines.exporting', { current: exporting.current, total: exporting.total })}</p>}
      </div>
    </section>
  );
}

export function RoutinesView({
  locale,
  state,
  selectedRoutineId,
  onSelectRoutine,
  onCreateRoutine,
  onRenameRoutine,
  onRequestDeleteRoutine,
  onPresentRoutine,
  onAddStep,
  onRemoveStep,
  onMoveStep,
  onShowCard,
  onExportRoutine,
  onPrintRoutine,
  onLoadDemo,
  onCreateCustomCard,
  suggestedFirstCardId,
  exportProgress,
  isWriter,
}: RoutinesViewProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const [newTitle, setNewTitle] = useState('');
  const [firstCardId, setFirstCardId] = useState(state.cards[0]?.id ?? '');
  const selectedRoutine = state.routines.find((routine) => routine.id === selectedRoutineId) ?? null;
  const atRoutineLimit = state.routines.length >= MAX_ROUTINES;

  // A card created from the "new routine" panel becomes the selected first card.
  useEffect(() => {
    if (suggestedFirstCardId && state.cards.some((card) => card.id === suggestedFirstCardId)) {
      setFirstCardId(suggestedFirstCardId);
    }
  }, [suggestedFirstCardId, state.cards]);

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    const chosen = firstCardId || state.cards[0]?.id || '';
    if (!title || !chosen || atRoutineLimit) return;
    onCreateRoutine(title, chosen);
    setNewTitle('');
  };

  return (
    <section className="view routines-view" aria-labelledby="routines-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">{t('routines.eyebrow')}</p>
          <h1 id="routines-heading">{t('routines.title')}</h1>
          <p className="view-subtitle">{t('routines.subtitle')}</p>
        </div>
      </div>

      <div className="routines-layout">
        <div className="routines-sidebar">
          <section className="panel new-routine-panel" aria-labelledby="new-routine-heading">
            <h2 id="new-routine-heading">{t('routines.newTitle')}</h2>
            <form onSubmit={handleCreate} className="new-routine-form">
              <label className="field">
                <span className="field__label">{t('routines.nameLabel')}</span>
                <input
                  type="text"
                  value={newTitle}
                  maxLength={MAX_ROUTINE_TITLE_LENGTH}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder={t('routines.namePlaceholder')}
                  disabled={!isWriter || atRoutineLimit}
                />
              </label>
              <label className="field">
                <span className="field__label">{t('routines.firstCardLabel')}</span>
                <select value={firstCardId} onChange={(event) => setFirstCardId(event.target.value)} disabled={!isWriter || atRoutineLimit}>
                  {state.cards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.title.en || card.title.zh} / {card.title.zh || card.title.en}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="button button--primary" disabled={!isWriter || atRoutineLimit || !newTitle.trim()}>
                {t('routines.create')}
              </button>
              <button
                type="button"
                className="button button--soft button--small"
                onClick={() => onCreateCustomCard(null)}
                disabled={!isWriter || atRoutineLimit}
              >
                {t('routines.newCardForFirst')}
              </button>
              <p className="field__hint">{t('routines.newCardForFirstHint')}</p>
              {atRoutineLimit && <p className="field__warning">{t('routines.limitReached')}</p>}
            </form>
          </section>

          <section className="panel routines-list-panel" aria-labelledby="routines-list-heading">
            <div className="panel__head">
              <h2 id="routines-list-heading">{t('routines.listTitle')}</h2>
              <span className="count-chip">{state.routines.length}</span>
            </div>
            {state.routines.length === 0 ? (
              <div className="empty-state empty-state--compact">
                <h3>{t('routines.emptyTitle')}</h3>
                <p>{t('routines.emptyBody')}</p>
                <button type="button" className="button button--soft" onClick={onLoadDemo} disabled={!isWriter}>
                  {t('library.demoButton')}
                </button>
              </div>
            ) : (
              <ul className="routine-list" aria-label={t('routines.listAria')}>
                {state.routines.map((routine) => {
                  const selected = routine.id === selectedRoutineId;
                  return (
                    <li key={routine.id} className={`routine-list__item${selected ? ' is-selected' : ''}`}>
                      <button
                        type="button"
                        className="routine-list__select"
                        aria-pressed={selected}
                        onClick={() => onSelectRoutine(routine.id)}
                      >
                        <span className="routine-list__title">{routine.title}</span>
                        <span className="routine-list__meta">
                          {stepWord(routine.cardIds.length, locale)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="icon-button icon-button--soft routine-list__play"
                        onClick={() => onPresentRoutine(routine.id)}
                        disabled={!isWriter}
                        aria-label={`${t('routines.present')} — ${routine.title}`}
                        title={t('routines.present')}
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
                        </svg>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="routines-main">
          {selectedRoutine ? (
            <RoutineDetail
              key={selectedRoutine.id}
              locale={locale}
              routine={selectedRoutine}
              state={state}
              onRenameRoutine={onRenameRoutine}
              onRequestDeleteRoutine={onRequestDeleteRoutine}
              onPresentRoutine={onPresentRoutine}
              onAddStep={onAddStep}
              onRemoveStep={onRemoveStep}
              onMoveStep={onMoveStep}
              onShowCard={onShowCard}
              onExportRoutine={onExportRoutine}
              onPrintRoutine={onPrintRoutine}
              onCreateCustomCard={onCreateCustomCard}
              exportProgress={exportProgress}
              isWriter={isWriter}
            />
          ) : (
            <section className="panel routine-placeholder">
              <div className="empty-state__art" aria-hidden="true">
                <Icon iconId="line-up" size={52} />
              </div>
              <h2>{t('routines.emptyTitle')}</h2>
              <p>{state.routines.length === 0 ? t('routines.emptyBody') : t('routines.selectHint')}</p>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
