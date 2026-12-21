import { localizedBlocks } from './builtins';
import {
  MAX_CARDS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MAX_INSTRUCTION_LENGTH,
  MAX_ROUTINE_CARDS,
  MAX_ROUTINE_TITLE_LENGTH,
  MAX_ROUTINES,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_IMAGE_BYTES,
  SCHEMA_VERSION,
  SHORTCUT_KEYS,
  VOLUME_LEVELS,
  type Card,
  type Display,
  type LanguageDisplay,
  type PublicAsset,
  type PublicCardFrame,
  type PublicFrame,
  type ShortcutKey,
  type Volume,
} from './types';

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
}

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_LANGUAGES = new Set(['en', 'zh', 'both']);
const ALLOWED_LOCALES = new Set(['en-GB', 'zh-Hans']);
const SHORTCUT_SET = new Set<string>(SHORTCUT_KEYS);
const VOLUME_SET = new Set<string>(VOLUME_LEVELS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, max = 10_000): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isBilingual(value: unknown): value is { en: string; zh: string } {
  return isRecord(value) && typeof value.en === 'string' && typeof value.zh === 'string';
}

function validateCardShape(card: unknown, path: string, issues: ValidationIssue[], assetIds: Set<string>, requireId = true): void {
  if (!isRecord(card)) {
    issues.push({ code: 'card_shape', path, message: 'Card must be an object.' });
    return;
  }
  if (requireId && !isNonEmptyString(card.id, 200)) {
    issues.push({ code: 'card_id', path: `${path}.id`, message: 'Card ID must be a non-empty string.' });
  }
  if (card.kind !== 'builtin' && card.kind !== 'custom') {
    issues.push({ code: 'card_kind', path: `${path}.kind`, message: 'Card kind must be builtin or custom.' });
  }
  if (!isNonEmptyString(card.iconId, 64)) {
    issues.push({ code: 'card_icon', path: `${path}.iconId`, message: 'Card icon ID is missing or too long.' });
  }
  if (card.assetId !== undefined) {
    if (typeof card.assetId !== 'string' || !assetIds.has(card.assetId)) {
      issues.push({ code: 'card_asset_ref', path: `${path}.assetId`, message: 'Card image asset does not exist.' });
    }
  }
  if (!isBilingual(card.title)) {
    issues.push({ code: 'title_shape', path: `${path}.title`, message: 'Card title must contain English and Chinese strings.' });
  } else {
    if (card.title.en.length > MAX_TITLE_LENGTH || card.title.zh.length > MAX_TITLE_LENGTH) {
      issues.push({ code: 'title_too_long', path: `${path}.title`, message: `Card title exceeds ${MAX_TITLE_LENGTH} characters.` });
    }
    if (!isNonEmptyString(card.title.en, MAX_TITLE_LENGTH) && !isNonEmptyString(card.title.zh, MAX_TITLE_LENGTH)) {
      issues.push({ code: 'title_missing', path: `${path}.title`, message: 'Card title needs at least one language.' });
    }
  }
  if (!isBilingual(card.instruction)) {
    issues.push({ code: 'instruction_shape', path: `${path}.instruction`, message: 'Card instruction must contain English and Chinese strings.' });
  } else {
    if (card.instruction.en.length > MAX_INSTRUCTION_LENGTH || card.instruction.zh.length > MAX_INSTRUCTION_LENGTH) {
      issues.push({
        code: 'instruction_too_long',
        path: `${path}.instruction`,
        message: `Card instruction exceeds ${MAX_INSTRUCTION_LENGTH} characters.`,
      });
    }
    if (!isNonEmptyString(card.instruction.en, MAX_INSTRUCTION_LENGTH) && !isNonEmptyString(card.instruction.zh, MAX_INSTRUCTION_LENGTH)) {
      issues.push({ code: 'instruction_missing', path: `${path}.instruction`, message: 'Card instruction needs at least one language.' });
    }
  }
  if (card.volume !== undefined && (typeof card.volume !== 'string' || !VOLUME_SET.has(card.volume))) {
    issues.push({ code: 'card_volume', path: `${path}.volume`, message: 'Card volume expectation is not recognised.' });
  }
}

function validateDisplayShape(display: unknown, path: string, issues: ValidationIssue[], assetIds: Set<string>): void {
  if (!isRecord(display)) {
    issues.push({ code: 'display_shape', path, message: 'Display state must be an object.' });
    return;
  }
  if (typeof display.language !== 'string' || !ALLOWED_LANGUAGES.has(display.language)) {
    issues.push({ code: 'display_language', path: `${path}.language`, message: 'Display language is not recognised.' });
  }
  if (typeof display.blank !== 'boolean') {
    issues.push({ code: 'display_blank', path: `${path}.blank`, message: 'Display blank flag must be boolean.' });
  }
  if (!Number.isInteger(display.revision) || (display.revision as number) < 0) {
    issues.push({ code: 'display_revision', path: `${path}.revision`, message: 'Display revision must be a non-negative integer.' });
  }
  if (display.cardSnapshot !== null) {
    validateCardShape(display.cardSnapshot, `${path}.cardSnapshot`, issues, assetIds, true);
  }
}

/**
 * Independent state validator. It shares no logic with the reducer and is used
 * before every IndexedDB commit and every import/replace operation.
 */
export function validateAppState(value: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    return [{ code: 'state_shape', path: '', message: 'Signal state must be an object.' }];
  }
  if (value.schemaVersion !== SCHEMA_VERSION) {
    issues.push({ code: 'schema_version', path: 'schemaVersion', message: `Unsupported schema version (expected ${SCHEMA_VERSION}).` });
  }
  if (!Number.isInteger(value.revision) || (value.revision as number) < 0) {
    issues.push({ code: 'state_revision', path: 'revision', message: 'State revision must be a non-negative integer.' });
  }

  // Assets first: cards and display snapshots reference them.
  const assetIds = new Set<string>();
  let totalAssetBytes = 0;
  if (!Array.isArray(value.assets)) {
    issues.push({ code: 'assets_shape', path: 'assets', message: 'Assets must be an array.' });
  } else {
    value.assets.forEach((asset, index) => {
      const path = `assets[${index}]`;
      if (!isRecord(asset)) {
        issues.push({ code: 'asset_shape', path, message: 'Asset must be an object.' });
        return;
      }
      if (!isNonEmptyString(asset.id, 200) || assetIds.has(asset.id)) {
        issues.push({ code: 'asset_id', path: `${path}.id`, message: 'Asset ID is missing, too long or duplicated.' });
      } else {
        assetIds.add(asset.id);
      }
      if (!isNonEmptyString(asset.name, 255)) {
        issues.push({ code: 'asset_name', path: `${path}.name`, message: 'Asset name is missing.' });
      }
      if (typeof asset.mime !== 'string' || !ALLOWED_MIME.has(asset.mime)) {
        issues.push({ code: 'asset_mime', path: `${path}.mime`, message: 'Asset MIME type must be PNG, JPEG or WebP.' });
      }
      const size = asset.size;
      if (!Number.isInteger(size) || (size as number) <= 0 || (size as number) > MAX_IMAGE_BYTES) {
        issues.push({ code: 'asset_size', path: `${path}.size`, message: 'Asset exceeds the 5 MB per-image limit.' });
      } else {
        totalAssetBytes += size as number;
      }
      const width = asset.width;
      const height = asset.height;
      if (!Number.isInteger(width) || !Number.isInteger(height) || (width as number) <= 0 || (height as number) <= 0) {
        issues.push({ code: 'asset_dimensions', path, message: 'Asset dimensions must be positive integers.' });
      } else if ((width as number) > MAX_IMAGE_EDGE || (height as number) > MAX_IMAGE_EDGE) {
        issues.push({ code: 'asset_too_large', path, message: `Asset images must be resized to fit within ${MAX_IMAGE_EDGE}px.` });
      }
    });
    if (totalAssetBytes > MAX_TOTAL_IMAGE_BYTES) {
      issues.push({ code: 'assets_total_size', path: 'assets', message: 'Total image bytes exceed the 30 MB limit.' });
    }
  }

  // Cards
  const cardIds = new Set<string>();
  if (!Array.isArray(value.cards)) {
    issues.push({ code: 'cards_shape', path: 'cards', message: 'Cards must be an array.' });
  } else {
    if (value.cards.length > MAX_CARDS) {
      issues.push({ code: 'cards_limit', path: 'cards', message: `Signal supports at most ${MAX_CARDS} cards.` });
    }
    value.cards.forEach((card, index) => {
      const path = `cards[${index}]`;
      validateCardShape(card, path, issues, assetIds);
      if (isRecord(card) && typeof card.id === 'string') {
        if (cardIds.has(card.id)) {
          issues.push({ code: 'card_id_duplicate', path: `${path}.id`, message: 'Card IDs must be unique.' });
        }
        cardIds.add(card.id);
      }
    });
  }

  // Routines
  const routineIds = new Set<string>();
  if (!Array.isArray(value.routines)) {
    issues.push({ code: 'routines_shape', path: 'routines', message: 'Routines must be an array.' });
  } else {
    if (value.routines.length > MAX_ROUTINES) {
      issues.push({ code: 'routines_limit', path: 'routines', message: `Signal supports at most ${MAX_ROUTINES} routines.` });
    }
    value.routines.forEach((routine, index) => {
      const path = `routines[${index}]`;
      if (!isRecord(routine)) {
        issues.push({ code: 'routine_shape', path, message: 'Routine must be an object.' });
        return;
      }
      if (!isNonEmptyString(routine.id, 200) || routineIds.has(routine.id)) {
        issues.push({ code: 'routine_id', path: `${path}.id`, message: 'Routine ID is missing, too long or duplicated.' });
      } else {
        routineIds.add(routine.id);
      }
      if (!isNonEmptyString(routine.title, MAX_ROUTINE_TITLE_LENGTH)) {
        issues.push({ code: 'routine_title', path: `${path}.title`, message: `Routine title must be 1–${MAX_ROUTINE_TITLE_LENGTH} characters.` });
      }
      if (!Array.isArray(routine.cardIds)) {
        issues.push({ code: 'routine_cards_shape', path: `${path}.cardIds`, message: 'Routine cards must be an array.' });
        return;
      }
      if (routine.cardIds.length < 1 || routine.cardIds.length > MAX_ROUTINE_CARDS) {
        issues.push({
          code: 'routine_length',
          path: `${path}.cardIds`,
          message: `A routine must contain between 1 and ${MAX_ROUTINE_CARDS} cards.`,
        });
      }
      const seen = new Set<string>();
      routine.cardIds.forEach((cardId, cardIndex) => {
        if (typeof cardId !== 'string' || !cardIds.has(cardId)) {
          issues.push({ code: 'routine_card_ref', path: `${path}.cardIds[${cardIndex}]`, message: 'Routine references a card that does not exist.' });
        } else if (seen.has(cardId)) {
          issues.push({ code: 'routine_duplicate_card', path: `${path}.cardIds[${cardIndex}]`, message: 'A routine cannot contain the same card twice.' });
        }
        if (typeof cardId === 'string') seen.add(cardId);
      });
    });
  }

  // Shortcuts
  if (!Array.isArray(value.shortcuts)) {
    issues.push({ code: 'shortcuts_shape', path: 'shortcuts', message: 'Shortcuts must be an array.' });
  } else {
    const keys = new Set<string>();
    const shortcutCards = new Set<string>();
    value.shortcuts.forEach((shortcut, index) => {
      const path = `shortcuts[${index}]`;
      if (!isRecord(shortcut)) {
        issues.push({ code: 'shortcut_shape', path, message: 'Shortcut must be an object.' });
        return;
      }
      if (typeof shortcut.key !== 'string' || !SHORTCUT_SET.has(shortcut.key)) {
        issues.push({ code: 'shortcut_key', path: `${path}.key`, message: 'Shortcut keys must be 1–9.' });
      } else if (keys.has(shortcut.key)) {
        issues.push({ code: 'shortcut_duplicate_key', path: `${path}.key`, message: 'Each shortcut key can be assigned only once.' });
      } else {
        keys.add(shortcut.key);
      }
      if (typeof shortcut.cardId !== 'string' || !cardIds.has(shortcut.cardId)) {
        issues.push({ code: 'shortcut_card_ref', path: `${path}.cardId`, message: 'Shortcut references a card that does not exist.' });
      } else if (shortcutCards.has(shortcut.cardId)) {
        issues.push({ code: 'shortcut_duplicate_card', path: `${path}.cardId`, message: 'A card can be assigned to only one shortcut.' });
      } else {
        shortcutCards.add(shortcut.cardId);
      }
    });
  }

  // Favourites
  if (!Array.isArray(value.favourites)) {
    issues.push({ code: 'favourites_shape', path: 'favourites', message: 'Favourites must be an array.' });
  } else {
    const seen = new Set<string>();
    value.favourites.forEach((cardId, index) => {
      if (typeof cardId !== 'string' || !cardIds.has(cardId)) {
        issues.push({ code: 'favourite_card_ref', path: `favourites[${index}]`, message: 'Favourite references a card that does not exist.' });
      } else if (seen.has(cardId)) {
        issues.push({ code: 'favourite_duplicate', path: `favourites[${index}]`, message: 'A card can only be favourited once.' });
      }
      if (typeof cardId === 'string') seen.add(cardId);
    });
  }

  // Settings
  if (!isRecord(value.settings) || typeof value.settings.locale !== 'string' || !ALLOWED_LOCALES.has(value.settings.locale)) {
    issues.push({ code: 'settings_locale', path: 'settings.locale', message: 'UI locale must be en-GB or zh-Hans.' });
  }

  // Display
  validateDisplayShape(value.display, 'display', issues, assetIds);

  // Stage / session
  if (!isRecord(value.stage) || typeof value.stage.active !== 'boolean') {
    issues.push({ code: 'stage_shape', path: 'stage', message: 'Stage state must include a boolean active flag.' });
  } else {
    const source = value.stage.source;
    if (source !== null) {
      if (!isRecord(source)) {
        issues.push({ code: 'stage_source', path: 'stage.source', message: 'Stage source must be an object or null.' });
      } else if (!value.stage.active) {
        issues.push({ code: 'stage_inactive_source', path: 'stage.source', message: 'An inactive stage must not keep a source.' });
      } else if (source.type === 'card') {
        if (typeof source.cardId !== 'string' || !cardIds.has(source.cardId)) {
          issues.push({ code: 'stage_card_ref', path: 'stage.source.cardId', message: 'Stage references a card that does not exist.' });
        } else if (isRecord(value.display) && isRecord(value.display.cardSnapshot) && value.display.cardSnapshot.id !== source.cardId) {
          issues.push({ code: 'stage_snapshot_mismatch', path: 'display.cardSnapshot', message: 'Display snapshot does not match the staged card.' });
        }
      } else if (source.type === 'routine') {
        const routine = Array.isArray(value.routines)
          ? (value.routines as unknown[]).find((item) => isRecord(item) && item.id === source.routineId)
          : undefined;
        if (!isRecord(routine) || !Array.isArray(routine.cardIds)) {
          issues.push({ code: 'stage_routine_ref', path: 'stage.source.routineId', message: 'Stage references a routine that does not exist.' });
        } else if (
          !Number.isInteger(source.index) ||
          (source.index as number) < 0 ||
          (source.index as number) >= routine.cardIds.length
        ) {
          issues.push({ code: 'stage_routine_index', path: 'stage.source.index', message: 'Stage routine index is out of bounds.' });
        } else if (
          isRecord(value.display) &&
          isRecord(value.display.cardSnapshot) &&
          value.display.cardSnapshot.id !== routine.cardIds[source.index as number]
        ) {
          issues.push({ code: 'stage_snapshot_mismatch', path: 'display.cardSnapshot', message: 'Display snapshot does not match the staged routine card.' });
        }
      } else {
        issues.push({ code: 'stage_source_type', path: 'stage.source.type', message: 'Stage source type is not recognised.' });
      }
    }
  }

  return issues;
}

/**
 * Independent export projection: builds the exact, minimal card frame that may
 * be drawn to PNG or sent to a read-only projector window. Unknown properties
 * on teacher objects are never copied into the projection.
 */
export function projectDisplayFrame(
  display: Display,
  imageDataUrls: ReadonlyMap<string, string>,
): { frame: PublicFrame | null; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  if (!display || typeof display !== 'object') {
    return { frame: null, issues: [{ code: 'display_missing', path: 'display', message: 'No display state is available.' }] };
  }
  if (!ALLOWED_LANGUAGES.has(display.language)) {
    issues.push({ code: 'display_language', path: 'display.language', message: 'Display language is not recognised.' });
  }
  const language: LanguageDisplay = display.language;
  if (display.blank) {
    return { frame: { blank: true, language, card: null }, issues };
  }
  const snapshot = display.cardSnapshot;
  if (!snapshot) {
    return { frame: { blank: false, language, card: null }, issues };
  }
  const titleBlocks = localizedBlocks(snapshot.title, language);
  const instructionBlocks = localizedBlocks(snapshot.instruction, language);
  if (titleBlocks.length === 0) {
    issues.push({ code: 'missing_title', path: 'display.cardSnapshot.title', message: 'This card has no title in the selected display language.' });
  }
  if (instructionBlocks.length === 0) {
    issues.push({
      code: 'missing_instruction',
      path: 'display.cardSnapshot.instruction',
      message: 'This card has no instruction in the selected display language.',
    });
  }
  if (issues.length > 0) return { frame: null, issues };

  let imageDataUrl: string | undefined;
  if (snapshot.assetId) {
    const dataUrl = imageDataUrls.get(snapshot.assetId);
    if (dataUrl && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      imageDataUrl = dataUrl;
    } else {
      issues.push({ code: 'missing_image', path: 'display.cardSnapshot.assetId', message: 'The custom image for this card could not be loaded.' });
    }
  }

  const title = { en: snapshot.title.en.slice(0, MAX_TITLE_LENGTH), zh: snapshot.title.zh.slice(0, MAX_TITLE_LENGTH) };
  const instruction = {
    en: snapshot.instruction.en.slice(0, MAX_INSTRUCTION_LENGTH),
    zh: snapshot.instruction.zh.slice(0, MAX_INSTRUCTION_LENGTH),
  };
  const card: PublicCardFrame = { title, instruction, iconId: snapshot.iconId };
  if (snapshot.volume) card.volume = snapshot.volume as Volume;
  if (imageDataUrl) card.imageDataUrl = imageDataUrl;
  return { frame: { blank: false, language, card }, issues };
}

export function assertValidPublicFrame(value: unknown): value is PublicFrame {
  if (!isRecord(value) || typeof value.blank !== 'boolean' || typeof value.language !== 'string' || !ALLOWED_LANGUAGES.has(value.language)) {
    return false;
  }
  if (value.card === null) return true;
  if (!isRecord(value.card)) return false;
  const allowedKeys = new Set(['title', 'instruction', 'iconId', 'volume', 'imageDataUrl']);
  if (Object.keys(value.card).some((key) => !allowedKeys.has(key))) return false;
  if (!isBilingual(value.card.title) || !isBilingual(value.card.instruction)) return false;
  if (value.card.title.en.length > MAX_TITLE_LENGTH || value.card.title.zh.length > MAX_TITLE_LENGTH) return false;
  if (value.card.instruction.en.length > MAX_INSTRUCTION_LENGTH || value.card.instruction.zh.length > MAX_INSTRUCTION_LENGTH) return false;
  if (!isNonEmptyString(value.card.iconId, 64)) return false;
  if (value.card.volume !== undefined && (typeof value.card.volume !== 'string' || !VOLUME_SET.has(value.card.volume))) return false;
  if (value.card.imageDataUrl !== undefined) {
    if (typeof value.card.imageDataUrl !== 'string') return false;
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value.card.imageDataUrl)) return false;
    if (value.card.imageDataUrl.length > 4 * 1024 * 1024) return false;
  }
  return true;
}

/** Used by the import preview to describe assets before any state mutation. */
export function describePublicAsset(asset: PublicAsset): string {
  return `${asset.name} (${asset.mime}, ${Math.ceil(asset.size / 1024)} KB)`;
}

/** Shortcut assignment checks for the editor, kept independent from the reducer. */
export function canAssignShortcut(
  shortcuts: { key: string; cardId: string }[],
  key: string,
  cardId: string,
): { ok: boolean; code?: string } {
  if (!SHORTCUT_SET.has(key)) return { ok: false, code: 'shortcut_key' };
  if (shortcuts.some((item) => item.key === key && item.cardId !== cardId)) return { ok: false, code: 'shortcut_duplicate_key' };
  if (shortcuts.some((item) => item.cardId === cardId && item.key !== key)) return { ok: false, code: 'shortcut_duplicate_card' };
  return { ok: true };
}

export function selectedTextForExport(card: Pick<Card, 'title' | 'instruction'>, language: LanguageDisplay): {
  title: string[];
  instruction: string[];
} {
  return {
    title: localizedBlocks(card.title, language).map((block) => block.text),
    instruction: localizedBlocks(card.instruction, language).map((block) => block.text),
  };
}

export function shortcutLabel(key: ShortcutKey): string {
  return key;
}
