export const SCHEMA_VERSION = 1 as const;
export const APP_VERSION = '1.0.0';

export const MAX_CARDS = 300;
export const MAX_ROUTINES = 100;
export const MAX_ROUTINE_CARDS = 30;
export const MAX_TITLE_LENGTH = 100;
export const MAX_INSTRUCTION_LENGTH = 500;
export const MAX_ROUTINE_TITLE_LENGTH = 80;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 30 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1024;
export const MAX_IMPORT_BYTES = 46 * 1024 * 1024;
export const VOLUME_LEVELS = ['silent', 'whisper', 'conversation', 'presentation'] as const;
export const SHORTCUT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export type Locale = 'en-GB' | 'zh-Hans';
export type LanguageDisplay = 'en' | 'zh' | 'both';
export type TextLanguage = 'en' | 'zh';
export type CardKind = 'builtin' | 'custom';
export type Volume = (typeof VOLUME_LEVELS)[number];
export type ShortcutKey = (typeof SHORTCUT_KEYS)[number];

export interface BilingualText {
  en: string;
  zh: string;
}

export interface Card {
  id: string;
  kind: CardKind;
  iconId: string;
  assetId?: string;
  title: BilingualText;
  instruction: BilingualText;
  volume?: Volume;
}

export interface AssetMeta {
  id: string;
  name: string;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  size: number;
  width: number;
  height: number;
}

export interface Routine {
  id: string;
  title: string;
  cardIds: string[];
}

export interface Shortcut {
  key: ShortcutKey;
  cardId: string;
}

export interface Display {
  cardSnapshot: Card | null;
  language: LanguageDisplay;
  revision: number;
  blank: boolean;
}

export type StageSource =
  | { type: 'card'; cardId: string }
  | { type: 'routine'; routineId: string; index: number };

export interface StageState {
  active: boolean;
  source: StageSource | null;
}

export interface Settings {
  locale: Locale;
}

export interface AppState {
  schemaVersion: typeof SCHEMA_VERSION;
  revision: number;
  cards: Card[];
  routines: Routine[];
  shortcuts: Shortcut[];
  favourites: string[];
  assets: AssetMeta[];
  settings: Settings;
  display: Display;
  stage: StageState;
}

export type CardPatch = Partial<Pick<Card, 'iconId' | 'title' | 'instruction'>> & {
  /** `null` removes the optional volume expectation; `undefined` leaves it untouched. */
  volume?: Volume | null;
  /** `null` removes the current custom image; `undefined` leaves it untouched. */
  assetId?: string | null;
};

export type SignalAction =
  | { type: 'HYDRATE'; state: AppState }
  | { type: 'SET_LOCALE'; locale: Locale }
  | { type: 'ADD_ASSET'; asset: AssetMeta }
  | { type: 'ADD_CARD'; card: Card }
  | { type: 'UPDATE_CARD'; cardId: string; patch: CardPatch }
  | { type: 'REPLACE_CARD'; card: Card }
  | { type: 'DELETE_CARD'; cardId: string; removeFromRoutines?: boolean }
  | { type: 'TOGGLE_FAVOURITE'; cardId: string }
  | { type: 'ASSIGN_SHORTCUT'; key: ShortcutKey; cardId: string | null }
  | { type: 'CLEAR_SHORTCUTS' }
  | { type: 'ADD_ROUTINE'; title: string; cardId: string; routineId?: string }
  | { type: 'RENAME_ROUTINE'; routineId: string; title: string }
  | { type: 'DELETE_ROUTINE'; routineId: string }
  | { type: 'ADD_CARD_TO_ROUTINE'; routineId: string; cardId: string }
  | { type: 'REMOVE_CARD_FROM_ROUTINE'; routineId: string; cardId: string }
  | { type: 'MOVE_CARD_IN_ROUTINE'; routineId: string; cardId: string; direction: -1 | 1 }
  | { type: 'SHOW_CARD'; cardId: string }
  | { type: 'SHOW_BLANK' }
  | { type: 'CLEAR_DISPLAY' }
  | { type: 'APPLY_DISPLAY_CHANGE' }
  | { type: 'SET_DISPLAY_LANGUAGE'; language: LanguageDisplay }
  | { type: 'PRESENT_ROUTINE'; routineId: string }
  | { type: 'STAGE_NEXT' }
  | { type: 'STAGE_PREV' }
  | { type: 'STAGE_JUMP'; index: number }
  | { type: 'STAGE_EXIT' };

/** Minimal, validated card frame sent to the read-only projector window. */
export interface PublicCardFrame {
  title: BilingualText;
  instruction: BilingualText;
  iconId: string;
  volume?: Volume;
  imageDataUrl?: string;
}

export interface PublicFrame {
  blank: boolean;
  language: LanguageDisplay;
  card: PublicCardFrame | null;
}

export interface PublicAsset {
  id: string;
  name: string;
  mime: AssetMeta['mime'];
  size: number;
  width: number;
  height: number;
  dataUrl: string;
}
