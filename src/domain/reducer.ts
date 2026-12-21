import { cloneBuiltinCards, makeId } from './builtins';
import {
  MAX_CARDS,
  MAX_IMAGE_BYTES,
  MAX_INSTRUCTION_LENGTH,
  MAX_ROUTINE_CARDS,
  MAX_ROUTINE_TITLE_LENGTH,
  MAX_ROUTINES,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_IMAGE_BYTES,
  SHORTCUT_KEYS,
  type AppState,
  type BilingualText,
  type Card,
  type Routine,
  type SignalAction,
  type StageSource,
} from './types';

export function cloneCard(card: Card): Card {
  return {
    ...card,
    title: { ...card.title },
    instruction: { ...card.instruction },
  };
}

function clampBilingual(text: BilingualText, max: number): BilingualText {
  return { en: text.en.slice(0, max), zh: text.zh.slice(0, max) };
}

function clampCard(card: Card): Card {
  return {
    ...card,
    title: clampBilingual(card.title, MAX_TITLE_LENGTH),
    instruction: clampBilingual(card.instruction, MAX_INSTRUCTION_LENGTH),
  };
}

function bump(state: AppState, patch: Partial<AppState>): AppState {
  return { ...state, ...patch, revision: state.revision + 1 };
}

function sourceForRoutine(source: StageSource | null): Extract<StageSource, { type: 'routine' }> | null {
  return source && source.type === 'routine' ? source : null;
}

export function stageSnapshotFor(
  routineId: string,
  index: number,
  routines: Routine[],
  cards: Card[],
): { source: StageSource; card: Card | null; index: number } | null {
  const routine = routines.find((item) => item.id === routineId);
  if (!routine || routine.cardIds.length === 0) return null;
  const safeIndex = Math.max(0, Math.min(index, routine.cardIds.length - 1));
  const card = cards.find((item) => item.id === routine.cardIds[safeIndex]);
  if (!card) return null;
  return { source: { type: 'routine', routineId, index: safeIndex }, card, index: safeIndex };
}

/**
 * Pure domain reducer. Every rule here is re-checked independently by
 * `validator.ts` before the state is committed to storage or imported.
 */
export function signalReducer(state: AppState, action: SignalAction): AppState {
  switch (action.type) {
    case 'HYDRATE':
      return action.state;

    case 'SET_LOCALE':
      if (state.settings.locale === action.locale) return state;
      return bump(state, { settings: { ...state.settings, locale: action.locale } });

    case 'ADD_ASSET': {
      const asset = action.asset;
      if (state.assets.some((item) => item.id === asset.id)) return state;
      const total = state.assets.reduce((sum, item) => sum + item.size, 0) + asset.size;
      if (asset.size <= 0 || asset.size > MAX_IMAGE_BYTES || total > MAX_TOTAL_IMAGE_BYTES) return state;
      return bump(state, { assets: [...state.assets, { ...asset }] });
    }

    case 'ADD_CARD': {
      if (state.cards.length >= MAX_CARDS) return state;
      if (state.cards.some((card) => card.id === action.card.id)) return state;
      if (action.card.assetId && !state.assets.some((asset) => asset.id === action.card.assetId)) return state;
      return bump(state, { cards: [...state.cards, clampCard(cloneCard(action.card))] });
    }

    case 'UPDATE_CARD': {
      const target = state.cards.find((card) => card.id === action.cardId);
      if (!target) return state;
      const patch = action.patch;
      if (patch.assetId && !state.assets.some((asset) => asset.id === patch.assetId)) return state;
      const updated: Card = cloneCard(target);
      if (patch.title) updated.title = clampBilingual(patch.title, MAX_TITLE_LENGTH);
      if (patch.instruction) updated.instruction = clampBilingual(patch.instruction, MAX_INSTRUCTION_LENGTH);
      if (patch.iconId !== undefined) updated.iconId = patch.iconId;
      if (patch.volume !== undefined) {
        if (patch.volume === null) delete updated.volume;
        else updated.volume = patch.volume;
      }
      if (patch.assetId === null) delete updated.assetId;
      else if (patch.assetId !== undefined) updated.assetId = patch.assetId;
      const cards = state.cards.map((card) => (card.id === action.cardId ? updated : card));
      return bump(state, { cards });
    }

    case 'REPLACE_CARD': {
      if (!state.cards.some((card) => card.id === action.card.id)) return state;
      if (action.card.assetId && !state.assets.some((asset) => asset.id === action.card.assetId)) return state;
      return bump(state, {
        cards: state.cards.map((card) => (card.id === action.card.id ? clampCard(cloneCard(action.card)) : card)),
      });
    }

    case 'DELETE_CARD': {
      const target = state.cards.find((card) => card.id === action.cardId);
      if (!target) return state;
      const isReferenced = state.routines.some((routine) => routine.cardIds.includes(action.cardId));
      if (isReferenced && !action.removeFromRoutines) return state;

      const cards = state.cards.filter((card) => card.id !== action.cardId);
      const routines = state.routines
        .map((routine) => ({ ...routine, cardIds: routine.cardIds.filter((id) => id !== action.cardId) }))
        .filter((routine) => routine.cardIds.length > 0);
      const shortcuts = state.shortcuts.filter((shortcut) => shortcut.cardId !== action.cardId);
      const favourites = state.favourites.filter((id) => id !== action.cardId);
      const usedAssets = new Set(cards.map((card) => card.assetId).filter(Boolean));
      if (state.display.cardSnapshot?.assetId) usedAssets.add(state.display.cardSnapshot.assetId);
      const assets = state.assets.filter((asset) => usedAssets.has(asset.id));
      let stage = state.stage;
      if (stage.source?.type === 'card' && stage.source.cardId === action.cardId) {
        stage = { active: false, source: null };
      } else if (stage.source?.type === 'routine') {
        const routineSource = stage.source;
        const routine = routines.find((item) => item.id === routineSource.routineId);
        const next = routine
          ? stageSnapshotFor(routine.id, Math.min(routineSource.index, routine.cardIds.length - 1), routines, cards)
          : null;
        stage = next ? { active: stage.active, source: next.source } : { active: false, source: null };
        if (next && stage.active && !state.display.blank) {
          const display = {
            ...state.display,
            cardSnapshot: cloneCard(next.card as Card),
            revision: state.display.revision + 1,
          };
          return bump(state, { cards, routines, shortcuts, favourites, assets, stage, display });
        }
      }
      return bump(state, { cards, routines, shortcuts, favourites, assets, stage });
    }

    case 'TOGGLE_FAVOURITE': {
      if (!state.cards.some((card) => card.id === action.cardId)) return state;
      const exists = state.favourites.includes(action.cardId);
      const favourites = exists
        ? state.favourites.filter((id) => id !== action.cardId)
        : [...state.favourites, action.cardId];
      return bump(state, { favourites });
    }

    case 'ASSIGN_SHORTCUT': {
      if (!SHORTCUT_KEYS.includes(action.key)) return state;
      const withoutKey = state.shortcuts.filter((item) => item.key !== action.key);
      if (action.cardId === null) {
        if (withoutKey.length === state.shortcuts.length) return state;
        return bump(state, { shortcuts: withoutKey });
      }
      if (!state.cards.some((card) => card.id === action.cardId)) return state;
      const withoutCard = withoutKey.filter((item) => item.cardId !== action.cardId);
      return bump(state, { shortcuts: [...withoutCard, { key: action.key, cardId: action.cardId }] });
    }

    case 'CLEAR_SHORTCUTS':
      if (state.shortcuts.length === 0) return state;
      return bump(state, { shortcuts: [] });

    case 'ADD_ROUTINE': {
      if (state.routines.length >= MAX_ROUTINES) return state;
      const title = action.title.trim().slice(0, MAX_ROUTINE_TITLE_LENGTH);
      if (!title || !state.cards.some((card) => card.id === action.cardId)) return state;
      let id = action.routineId || makeId('routine');
      if (state.routines.some((routine) => routine.id === id)) {
        if (!action.routineId) id = makeId('routine');
        else return state;
      }
      return bump(state, { routines: [...state.routines, { id, title, cardIds: [action.cardId] }] });
    }

    case 'RENAME_ROUTINE': {
      const title = action.title.trim().slice(0, MAX_ROUTINE_TITLE_LENGTH);
      if (!title) return state;
      const routine = state.routines.find((item) => item.id === action.routineId);
      if (!routine || routine.title === title) return state;
      return bump(state, {
        routines: state.routines.map((item) => (item.id === action.routineId ? { ...item, title } : item)),
      });
    }

    case 'DELETE_ROUTINE': {
      if (!state.routines.some((routine) => routine.id === action.routineId)) return state;
      const routines = state.routines.filter((routine) => routine.id !== action.routineId);
      const stage =
        sourceForRoutine(state.stage.source)?.routineId === action.routineId
          ? { active: false, source: null }
          : state.stage;
      return bump(state, { routines, stage });
    }

    case 'ADD_CARD_TO_ROUTINE': {
      const routine = state.routines.find((item) => item.id === action.routineId);
      if (!routine) return state;
      if (!state.cards.some((card) => card.id === action.cardId)) return state;
      if (routine.cardIds.length >= MAX_ROUTINE_CARDS) return state;
      if (routine.cardIds.includes(action.cardId)) return state;
      return bump(state, {
        routines: state.routines.map((item) =>
          item.id === action.routineId ? { ...item, cardIds: [...item.cardIds, action.cardId] } : item,
        ),
      });
    }

    case 'REMOVE_CARD_FROM_ROUTINE': {
      const routine = state.routines.find((item) => item.id === action.routineId);
      if (!routine || !routine.cardIds.includes(action.cardId)) return state;
      if (routine.cardIds.length <= 1) return state;
      const indexInRoutine = routine.cardIds.indexOf(action.cardId);
      const routines = state.routines.map((item) =>
        item.id === action.routineId
          ? { ...item, cardIds: item.cardIds.filter((id) => id !== action.cardId) }
          : item,
      );
      let stage = state.stage;
      let display = state.display;
      const source = sourceForRoutine(state.stage.source);
      if (source?.routineId === action.routineId) {
        const changed = routines.find((item) => item.id === action.routineId) as Routine;
        const nextIndex = source.index > indexInRoutine ? source.index - 1 : Math.min(source.index, changed.cardIds.length - 1);
        const next = stageSnapshotFor(action.routineId, nextIndex, routines, state.cards);
        if (next) {
          stage = { active: state.stage.active, source: next.source };
          if (state.stage.active && !state.display.blank) {
            display = { ...state.display, cardSnapshot: cloneCard(next.card as Card), revision: state.display.revision + 1 };
          }
        }
      }
      return bump(state, { routines, stage, display });
    }

    case 'MOVE_CARD_IN_ROUTINE': {
      const routine = state.routines.find((item) => item.id === action.routineId);
      if (!routine) return state;
      const index = routine.cardIds.indexOf(action.cardId);
      const target = index + action.direction;
      if (index < 0 || target < 0 || target >= routine.cardIds.length) return state;
      const cardIds = [...routine.cardIds];
      [cardIds[index], cardIds[target]] = [cardIds[target], cardIds[index]];
      const routines = state.routines.map((item) =>
        item.id === action.routineId ? { ...item, cardIds } : item,
      );
      let stage = state.stage;
      let display = state.display;
      const source = sourceForRoutine(state.stage.source);
      if (source?.routineId === action.routineId) {
        const activeCardId = routine.cardIds[source.index];
        let newIndex = cardIds.indexOf(activeCardId);
        if (newIndex < 0) newIndex = 0;
        const next = stageSnapshotFor(action.routineId, newIndex, routines, state.cards);
        if (next) {
          stage = { active: state.stage.active, source: next.source };
          if (state.stage.active && !state.display.blank && next.card) {
            display = { ...state.display, cardSnapshot: cloneCard(next.card), revision: state.display.revision + 1 };
          }
        }
      }
      return bump(state, { routines, stage, display });
    }

    case 'SHOW_CARD': {
      const card = state.cards.find((item) => item.id === action.cardId);
      if (!card) return state;
      return bump(state, {
        display: { ...state.display, cardSnapshot: cloneCard(card), blank: false, revision: state.display.revision + 1 },
        stage: { active: true, source: { type: 'card', cardId: card.id } },
      });
    }

    case 'SHOW_BLANK':
      return bump(state, {
        display: { ...state.display, blank: true, revision: state.display.revision + 1 },
        stage: { active: true, source: state.stage.source },
      });

    case 'CLEAR_DISPLAY':
      return bump(state, {
        display: { ...state.display, cardSnapshot: null, blank: false, revision: state.display.revision + 1 },
        stage: { active: false, source: null },
      });

    case 'APPLY_DISPLAY_CHANGE': {
      const snapshot = state.display.cardSnapshot;
      if (!snapshot) return state;
      const current = state.cards.find((card) => card.id === snapshot.id);
      if (!current) return state;
      return bump(state, {
        display: {
          ...state.display,
          cardSnapshot: cloneCard(current),
          blank: false,
          revision: state.display.revision + 1,
        },
      });
    }

    case 'SET_DISPLAY_LANGUAGE': {
      if (state.display.language === action.language) return state;
      return bump(state, {
        display: { ...state.display, language: action.language, revision: state.display.revision + 1 },
      });
    }

    case 'PRESENT_ROUTINE': {
      const next = stageSnapshotFor(action.routineId, 0, state.routines, state.cards);
      if (!next || !next.card) return state;
      return bump(state, {
        display: { ...state.display, cardSnapshot: cloneCard(next.card), blank: false, revision: state.display.revision + 1 },
        stage: { active: true, source: next.source },
      });
    }

    case 'STAGE_NEXT':
    case 'STAGE_PREV': {
      const source = sourceForRoutine(state.stage.source);
      if (!source) return state;
      const routine = state.routines.find((item) => item.id === source.routineId);
      if (!routine) return state;
      const delta = action.type === 'STAGE_NEXT' ? 1 : -1;
      const nextIndex = source.index + delta;
      if (nextIndex < 0 || nextIndex >= routine.cardIds.length) return state;
      const next = stageSnapshotFor(source.routineId, nextIndex, state.routines, state.cards);
      if (!next || !next.card) return state;
      return bump(state, {
        display: { ...state.display, cardSnapshot: cloneCard(next.card), blank: false, revision: state.display.revision + 1 },
        stage: { active: true, source: next.source },
      });
    }

    case 'STAGE_JUMP': {
      const source = sourceForRoutine(state.stage.source);
      if (!source) return state;
      const routine = state.routines.find((item) => item.id === source.routineId);
      if (!routine || action.index < 0 || action.index >= routine.cardIds.length) return state;
      const next = stageSnapshotFor(source.routineId, action.index, state.routines, state.cards);
      if (!next || !next.card) return state;
      return bump(state, {
        display: { ...state.display, cardSnapshot: cloneCard(next.card), blank: false, revision: state.display.revision + 1 },
        stage: { active: true, source: next.source },
      });
    }

    case 'STAGE_EXIT':
      if (!state.stage.active && !state.stage.source) return state;
      return bump(state, { stage: { active: false, source: null } });

    default:
      return state;
  }
}

export function mergeBuiltinsPreservingEdits(state: AppState): AppState {
  const missing = cloneBuiltinCards().filter((builtin) => !state.cards.some((card) => card.id === builtin.id));
  if (missing.length === 0 || state.cards.length + missing.length > MAX_CARDS) return state;
  return bump(state, { cards: [...state.cards, ...missing] });
}
