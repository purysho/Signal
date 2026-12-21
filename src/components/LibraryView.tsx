import { useMemo, useState } from 'react';
import type { AppState, Card, Locale, Shortcut } from '../domain/types';
import { translate } from '../locales';
import { Icon } from './Icon';
import { VolumeBadge } from './VolumeBadge';

type Filter = 'all' | 'favourites' | 'builtin' | 'custom';

interface LibraryViewProps {
  locale: Locale;
  state: AppState;
  assetDataUrls: ReadonlyMap<string, string>;
  onNewCard: () => void;
  onEditCard: (cardId: string) => void;
  onRequestDeleteCard: (cardId: string) => void;
  onShowCard: (cardId: string) => void;
  onToggleFavourite: (cardId: string) => void;
  onLoadDemo: () => void;
  isWriter: boolean;
}

export function LibraryView({
  locale,
  state,
  assetDataUrls,
  onNewCard,
  onEditCard,
  onRequestDeleteCard,
  onShowCard,
  onToggleFavourite,
  onLoadDemo,
  isWriter,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const query = search.trim().toLowerCase();
  const t = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate(locale, key, params);

  const shortcutByCard = useMemo(() => {
    const map = new Map<string, Shortcut>();
    for (const shortcut of state.shortcuts) map.set(shortcut.cardId, shortcut);
    return map;
  }, [state.shortcuts]);

  const counts = useMemo(
    () => ({
      all: state.cards.length,
      favourites: state.cards.filter((card) => state.favourites.includes(card.id)).length,
      builtin: state.cards.filter((card) => card.kind === 'builtin').length,
      custom: state.cards.filter((card) => card.kind === 'custom').length,
    }),
    [state.cards, state.favourites],
  );

  const visibleCards = useMemo(() => {
    const filtered = state.cards.filter((card) => {
      if (filter === 'favourites' && !state.favourites.includes(card.id)) return false;
      if (filter === 'builtin' && card.kind !== 'builtin') return false;
      if (filter === 'custom' && card.kind !== 'custom') return false;
      if (!query) return true;
      const haystack = [card.title.en, card.title.zh, card.instruction.en, card.instruction.zh].join(' ').toLowerCase();
      return haystack.includes(query);
    });
    return filtered.sort((a, b) => {
      const favA = state.favourites.includes(a.id) ? 1 : 0;
      const favB = state.favourites.includes(b.id) ? 1 : 0;
      if (favA !== favB) return favB - favA;
      const indexA = state.cards.findIndex((card) => card.id === a.id);
      const indexB = state.cards.findIndex((card) => card.id === b.id);
      return indexA - indexB;
    });
  }, [state.cards, state.favourites, filter, query]);

  const showDemoBanner = state.cards.every((card) => card.kind === 'builtin') && state.routines.length === 0;
  const liveId = !state.display.blank ? state.display.cardSnapshot?.id : undefined;

  function emptyState(card: Card | null = null) {
    void card;
    if (query) return { title: t('library.emptyTitle'), body: t('library.emptyBody') };
    if (filter === 'custom') return { title: t('library.emptyCustomTitle'), body: t('library.emptyCustomBody') };
    if (filter === 'favourites') return { title: t('library.emptyFavTitle'), body: t('library.emptyFavBody') };
    return { title: t('library.emptyTitle'), body: t('library.emptyBody') };
  }

  const empty = emptyState();

  return (
    <section className="view library-view" aria-labelledby="library-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">{t('library.eyebrow')}</p>
          <h1 id="library-heading">{t('library.title')}</h1>
          <p className="view-subtitle">{t('library.subtitle')}</p>
        </div>
        <button type="button" className="button button--primary button--large" onClick={onNewCard} disabled={!isWriter}>
          <span aria-hidden="true">＋</span> {t('library.newCard')}
        </button>
      </div>

      {showDemoBanner && (
        <aside className="demo-banner" aria-label={t('library.demoTitle')}>
          <div className="demo-banner__art" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="demo-banner__copy">
            <h2>{t('library.demoTitle')}</h2>
            <p>{t('library.demoBody')}</p>
          </div>
          <button type="button" className="button button--ink" onClick={onLoadDemo} disabled={!isWriter}>
            {t('library.demoButton')}
          </button>
        </aside>
      )}

      <div className="library-toolbar">
        <label className="search-field">
          <span className="sr-only">{t('library.searchLabel')}</span>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M13 13l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('library.searchPlaceholder')}
            aria-label={t('library.searchLabel')}
          />
        </label>
        <div className="filter-tabs" role="group" aria-label={t('library.filterLabel')}>
          {(['all', 'favourites', 'builtin', 'custom'] as Filter[]).map((item) => (
            <button
              key={item}
              type="button"
              className={`filter-tab${filter === item ? ' is-active' : ''}`}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {t(`library.filter.${item}` as Parameters<typeof translate>[1])}
              <span className="filter-tab__count">{counts[item]}</span>
            </button>
          ))}
        </div>
        <span className="library-count" aria-live="polite">
          {t('library.count', { count: visibleCards.length })}
        </span>
      </div>

      {visibleCards.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__art" aria-hidden="true">
            <Icon iconId="think" size={54} />
          </div>
          <h2>{empty.title}</h2>
          <p>{empty.body}</p>
          {filter === 'custom' && !query && (
            <button type="button" className="button button--primary" onClick={onNewCard} disabled={!isWriter}>
              {t('library.newCard')}
            </button>
          )}
        </div>
      ) : (
        <div className="card-grid">
          {visibleCards.map((card) => {
            const favourite = state.favourites.includes(card.id);
            const shortcut = shortcutByCard.get(card.id);
            const isLive = liveId === card.id;
            const imageUrl = card.assetId ? assetDataUrls.get(card.assetId) : undefined;
            const friendlyTitle = card.title.en || card.title.zh;
            const missingTitleZh = !card.title.zh.trim();
            const missingEn = !card.title.en.trim() || !card.instruction.en.trim();
            const missingZh = missingTitleZh || !card.instruction.zh.trim();
            return (
              <article key={card.id} className={`card-tile${isLive ? ' card-tile--live' : ''}`} data-card-id={card.id}>
                <div className="card-tile__top">
                  <div className={`card-tile__icon card-tile__icon--${card.kind}`}>
                    {imageUrl ? <img src={imageUrl} alt="" draggable={false} /> : <Icon iconId={card.iconId} size={38} />}
                  </div>
                  <div className="card-tile__badges">
                    {isLive && <span className="pill pill--live">{t('library.onDisplay')}</span>}
                    {shortcut && (
                      <span className="pill pill--key" title={t('editor.shortcutLabel')} aria-label={t('library.shortcutBadge', { key: shortcut.key })}>
                        <kbd>{shortcut.key}</kbd>
                      </span>
                    )}
                    <button
                      type="button"
                      className={`favourite-button${favourite ? ' is-favourite' : ''}`}
                      onClick={() => onToggleFavourite(card.id)}
                      disabled={!isWriter}
                      aria-pressed={favourite}
                      aria-label={t(favourite ? 'library.favouriteRemove' : 'library.favouriteAdd', { title: friendlyTitle })}
                    >
                      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          d="M12 3.5l2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83L6.62 20.2l1.03-6L3.3 9.9l6-.9L12 3.5Z"
                          fill={favourite ? 'currentColor' : 'none'}
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
                <div className="card-tile__body">
                  <h3 className="card-tile__titles">
                    {card.title.en && <span lang="en-GB">{card.title.en}</span>}
                    {card.title.zh && <span lang="zh-Hans">{card.title.zh}</span>}
                  </h3>
                  {(missingZh || missingEn) && (
                    <div className="card-tile__missing">
                      {missingZh && <span className="pill pill--warn">{t('library.missingZh')}</span>}
                      {missingEn && <span className="pill pill--warn">{t('library.missingEn')}</span>}
                    </div>
                  )}
                  <div className="card-tile__instructions">
                    {card.instruction.en && <p lang="en-GB">{card.instruction.en}</p>}
                    {card.instruction.zh && <p lang="zh-Hans">{card.instruction.zh}</p>}
                  </div>
                </div>
                <div className="card-tile__meta">
                  {card.volume ? <VolumeBadge volume={card.volume} locale={locale} /> : <span className="muted-small">{t('library.noVolume')}</span>}
                </div>
                <div className="card-tile__actions">
                  <button type="button" className="button button--primary button--show" onClick={() => onShowCard(card.id)} disabled={!isWriter}>
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" fill="currentColor" />
                    </svg>
                    {t('library.show')}
                  </button>
                  <button
                    type="button"
                    className="button button--soft"
                    onClick={() => onEditCard(card.id)}
                    disabled={!isWriter}
                    aria-label={`${t('library.edit')} — ${friendlyTitle}`}
                  >
                    {t('library.edit')}
                  </button>
                  <button
                    type="button"
                    className="button button--ghost button--danger-text card-tile__delete"
                    onClick={() => onRequestDeleteCard(card.id)}
                    disabled={!isWriter}
                    aria-label={t('library.deleteLabel', { title: friendlyTitle })}
                    title={t('library.delete')}
                  >
                    {t('library.delete')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
