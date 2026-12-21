import { useEffect, type RefObject } from 'react';
import type { LanguageDisplay, Locale, PublicFrame, Routine } from '../domain/types';
import { translate } from '../locales';
import { Icon } from './Icon';
import { StageView } from './StageView';

interface StageOverlayProps {
  locale: Locale;
  overlayRef: RefObject<HTMLDivElement | null>;
  frame: PublicFrame | null;
  frameIssues: string[];
  fitWarning: string | null;
  routine: Routine | null;
  routineIndex: number;
  displayLanguage: LanguageDisplay;
  isWriter: boolean;
  onPrev: () => void;
  onNext: () => void;
  onBlank: () => void;
  onCycleLanguage: () => void;
  onOpenProjector: () => void;
  onFullscreen: () => void;
  onExit: () => void;
}

const NEXT_LANGUAGE: Record<LanguageDisplay, LanguageDisplay> = { en: 'zh', zh: 'both', both: 'en' };

export function StageOverlay({
  locale,
  overlayRef,
  frame,
  frameIssues,
  fitWarning,
  routine,
  routineIndex,
  displayLanguage,
  isWriter,
  onPrev,
  onNext,
  onBlank,
  onCycleLanguage,
  onOpenProjector,
  onFullscreen,
  onExit,
}: StageOverlayProps) {
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);
  const canNavigate = Boolean(routine) && routineIndex >= 0;

  // Opening the stage is a user gesture; try native fullscreen but keep the full-window fallback.
  useEffect(() => {
    const node = overlayRef.current;
    node?.focus({ preventScroll: true });
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled || !node || document.fullscreenElement) return;
      try {
        const result = node.requestFullscreen?.();
        if (result && typeof result.catch === 'function') result.catch(() => undefined);
      } catch {
        // Full-window overlay is the deliberate fallback.
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (document.fullscreenElement && node?.contains(document.fullscreenElement)) {
        void document.exitFullscreen?.().catch(() => undefined);
      }
    };
  }, [overlayRef]);

  return (
    <div
      className="stage-overlay"
      ref={overlayRef}
      role="region"
      aria-label={t('stage.previewTitle')}
      tabIndex={-1}
      data-testid="stage-overlay"
    >
      <div className="stage-overlay__canvas">
        <StageView frame={frame} locale={locale} />
      </div>

      {(frameIssues.length > 0 || fitWarning) && (
        <div className="stage-overlay__warning" role="alert">
          {frameIssues[0] ?? `${t('stage.fitBlocked')} ${fitWarning ?? ''}`}
        </div>
      )}

      <div className="stage-overlay__bar">
        <div className="stage-overlay__group">
          {canNavigate && routine ? (
            <>
              <button type="button" className="overlay-button" onClick={onPrev} disabled={!isWriter || routineIndex <= 0} aria-label={t('stage.prev')}>
                ←
              </button>
              <span className="overlay-step">
                {t('stage.routineStep', { current: routineIndex + 1, total: routine.cardIds.length })}
              </span>
              <button
                type="button"
                className="overlay-button"
                onClick={onNext}
                disabled={!isWriter || routineIndex >= routine.cardIds.length - 1}
                aria-label={t('stage.next')}
              >
                →
              </button>
            </>
          ) : (
            <span className="overlay-brand">
              <Icon iconId="listen" size={18} /> {t('stage.eyebrow')}
            </span>
          )}
        </div>

        <div className="stage-overlay__group stage-overlay__group--center">
          <button type="button" className="overlay-button overlay-button--text" onClick={onBlank} disabled={!isWriter}>
            ◐ <span>{t('stage.blank')}</span>
          </button>
          <button type="button" className="overlay-button overlay-button--text" onClick={onCycleLanguage} disabled={!isWriter}>
            A/文 <span>{t(`stage.lang.${displayLanguage}` as Parameters<typeof translate>[1])} → {t(`stage.lang.${NEXT_LANGUAGE[displayLanguage]}` as Parameters<typeof translate>[1])}</span>
          </button>
          <button type="button" className="overlay-button overlay-button--text" onClick={onOpenProjector}>
            ⧉ <span>{t('stage.overlayProjector')}</span>
          </button>
          <button type="button" className="overlay-button overlay-button--text" onClick={onFullscreen}>
            ⛶ <span>{t('stage.fullscreen')}</span>
          </button>
        </div>

        <div className="stage-overlay__group stage-overlay__group--end">
          <button type="button" className="overlay-button overlay-button--exit" onClick={onExit}>
            {t('stage.exit')}
          </button>
        </div>
      </div>
    </div>
  );
}
