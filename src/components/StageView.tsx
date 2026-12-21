import type { CSSProperties } from 'react';
import { localizedBlocks } from '../domain/builtins';
import type { LanguageDisplay, Locale, PublicCardFrame, PublicFrame, Volume } from '../domain/types';
import { translate, volumeText } from '../locales';
import { Icon } from './Icon';
import { VolumeBars } from './VolumeBadge';

interface StageViewProps {
  frame: PublicFrame | null;
  locale: Locale;
  compact?: boolean;
}

function sizeVars(card: PublicCardFrame, language: LanguageDisplay): CSSProperties {
  const both = language === 'both';
  const titleLen = Math.max(card.title.en.length, card.title.zh.length);
  const instructionLen = Math.max(card.instruction.en.length, card.instruction.zh.length);
  const total = titleLen * 2 + instructionLen;

  let titleSize: number;
  let instructionSize: number;
  if (both) {
    if (total <= 90) [titleSize, instructionSize] = [4.3, 2.85];
    else if (total <= 150) [titleSize, instructionSize] = [3.75, 2.5];
    else if (total <= 230) [titleSize, instructionSize] = [3.25, 2.2];
    else if (total <= 320) [titleSize, instructionSize] = [2.9, 1.95];
    else [titleSize, instructionSize] = [2.5, 1.72];
  } else if (total <= 70) [titleSize, instructionSize] = [6.1, 3.9];
  else if (total <= 120) [titleSize, instructionSize] = [5.3, 3.4];
  else if (total <= 190) [titleSize, instructionSize] = [4.6, 3.0];
  else if (total <= 280) [titleSize, instructionSize] = [4.0, 2.65];
  else [titleSize, instructionSize] = [3.5, 2.35];

  return {
    '--sv-title-size': `${titleSize}cqw`,
    '--sv-inst-size': `${instructionSize}cqw`,
  } as CSSProperties;
}

function volumeHead(language: LanguageDisplay): string {
  if (language === 'zh') return '音量要求';
  if (language === 'both') return '音量要求 · VOLUME';
  return 'VOLUME EXPECTATION';
}

function neutralLines(frame: PublicFrame): string[] {
  const clear = !frame.blank && !frame.card;
  if (frame.language === 'both') {
    return clear ? ['The display is clear.', '展示已清空。'] : ['Ready when you are.', '准备好就开始。'];
  }
  if (frame.language === 'zh') return [clear ? '展示已清空。' : '准备好就开始。'];
  return [clear ? 'The display is clear.' : 'Ready when you are.'];
}

/**
 * The single visual renderer shared by the editor preview, fullscreen stage,
 * projector window and print sheet. It only reads PublicFrame data.
 */
export function StageView({ frame, locale, compact = false }: StageViewProps) {
  const baseClass = `stage-view${compact ? ' stage-view--compact' : ''}`;
  if (!frame) {
    return (
      <div className={`${baseClass} stage-view--empty`} data-testid="stage-view" data-state="empty">
        <div className="sv-empty">
          <span className="sv-empty__mark" aria-hidden="true" />
          <strong>{translate(locale, 'stage.emptyPreview')}</strong>
          <span>{translate(locale, 'stage.emptyPreviewBody')}</span>
        </div>
      </div>
    );
  }

  const card = frame.card;
  if (frame.blank || !card) {
    const lines = neutralLines(frame);
    return (
      <div
        className={`${baseClass} stage-view--neutral`}
        data-testid="stage-view"
        data-state={frame.blank ? 'blank' : 'cleared'}
        role="img"
        aria-label={lines.join(' ')}
      >
        <div className="sv-neutral">
          <div className="sv-neutral__mark" aria-hidden="true">
            <span />
          </div>
          <p className="sv-neutral__line sv-neutral__line--primary">{lines[0]}</p>
          {lines[1] && <p className="sv-neutral__line sv-neutral__line--secondary">{lines[1]}</p>}
          <p className="sv-neutral__brand" aria-hidden="true">
            S I G N A L
          </p>
        </div>
      </div>
    );
  }

  const titleBlocks = localizedBlocks(card.title, frame.language);
  const instructionBlocks = localizedBlocks(card.instruction, frame.language);
  const showLabels = frame.language === 'both' || titleBlocks.some((block) => block.fallback) || instructionBlocks.some((block) => block.fallback);
  const volumeParts = card.volume ? volumeText(card.volume, frame.language).split(' · ') : [];
  const accessibleTitle = titleBlocks.map((block) => block.text).join(' / ');

  return (
    <div
      className={`${baseClass}${showLabels ? ' stage-view--labels' : ''}`}
      data-testid="stage-view"
      data-state="card"
      data-language={frame.language}
      role="img"
      aria-label={accessibleTitle}
      style={sizeVars(card, frame.language)}
    >
      <aside className="sv-panel">
        <div className="sv-wordmark" aria-hidden="true">
          <span className="sv-wordmark__dot" />
          <span>SIGNAL</span>
        </div>
        <div className="sv-tile">
          {card.imageDataUrl ? (
            <img src={card.imageDataUrl} alt="" draggable={false} />
          ) : (
            <Icon iconId={card.iconId} size={128} className="sv-tile__icon" />
          )}
        </div>
        {card.volume && (
          <div className="sv-volume" data-volume={card.volume}>
            <span className="sv-volume__head">{volumeHead(frame.language)}</span>
            <div className="sv-volume__row">
              <VolumeBars volume={card.volume as Volume} className="volume-bars--stage" />
              <div className="sv-volume__labels">
                <strong>{volumeParts[0]}</strong>
                {volumeParts[1] && <span>{volumeParts[1]}</span>}
              </div>
            </div>
          </div>
        )}
      </aside>
      <section className="sv-body">
        <div className="sv-rule" aria-hidden="true" />
        <div className="sv-content">
          {titleBlocks.map((titleBlock, index) => {
            const instructionBlock = instructionBlocks[index] ?? instructionBlocks[instructionBlocks.length - 1];
            const fallback = titleBlock.fallback || instructionBlock.fallback;
            return (
              <div className="sv-block" key={`${titleBlock.lang}-${index}`}>
                {showLabels && (
                  <span className="sv-lang">
                    {titleBlock.lang === 'en' ? 'ENGLISH' : '中文'}
                    {fallback ? (titleBlock.lang === 'en' ? ' · FALLBACK' : ' · 替代') : ''}
                  </span>
                )}
                <h2 className="sv-title">{titleBlock.text}</h2>
                <p className="sv-instruction">{instructionBlock.text}</p>
              </div>
            );
          })}
        </div>
        <footer className="sv-footer" aria-hidden="true">
          <strong>S I G N A L</strong>
          <span>{translate(locale, 'brand.tagline')}</span>
        </footer>
      </section>
    </div>
  );
}
