import { makeId } from '../domain/builtins';
import {
  APP_VERSION,
  MAX_CARDS,
  MAX_IMPORT_BYTES,
  MAX_ROUTINES,
  MAX_TOTAL_IMAGE_BYTES,
  SCHEMA_VERSION,
  type AppState,
  type AssetMeta,
  type Card,
  type PublicAsset,
  type Routine,
  type Shortcut,
} from '../domain/types';
import { validateAppState, type ValidationIssue } from '../domain/validator';
import { blobToDataUrl, validateImportedImage } from './assets';
import type { AssetRecord } from './storage';

export const EXPORT_FORMAT = 'signal-export';
export const EXPORT_VERSION = 1;
const MAX_DATA_URL_BUDGET = Math.ceil((MAX_TOTAL_IMAGE_BYTES * 4) / 3) + 64 * 1024;

export interface SignalExport {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  appVersion: string;
  exportedAt: string;
  document: AppState;
  assets: PublicAsset[];
}

export type ImportWarningField = 'titleEn' | 'titleZh' | 'instructionEn' | 'instructionZh';

export interface ImportWarning {
  cardId: string;
  title: string;
  missing: ImportWarningField[];
}

export interface ImportPreview {
  document: AppState;
  assets: AssetRecord[];
  counts: { cards: number; routines: number; shortcuts: number; assets: number };
  warnings: ImportWarning[];
}

export class ImportError extends Error {
  code: string;
  issues?: ValidationIssue[];
  constructor(code: string, message: string, issues?: ValidationIssue[]) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
    this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function buildBackup(state: AppState, assetRecords: AssetRecord[]): Promise<{ json: string; filename: string }> {
  const issues = validateAppState(state);
  if (issues.length > 0) throw new ImportError('invalid_state', 'Signal cannot export a document that fails validation.', issues);
  const payloadAssets: PublicAsset[] = [];
  for (const asset of assetRecords) {
    if (!state.assets.some((meta) => meta.id === asset.id)) continue;
    payloadAssets.push({
      id: asset.id,
      name: asset.name,
      mime: asset.mime,
      size: asset.size,
      width: asset.width,
      height: asset.height,
      dataUrl: await blobToDataUrl(asset.blob),
    });
  }
  const payload: SignalExport = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    document: state,
    assets: payloadAssets,
  };
  const date = new Date().toISOString().slice(0, 10);
  return { json: JSON.stringify(payload, null, 2), filename: `signal-backup-${date}.json` };
}

/** Parses, validates, size-caps and decodes an import completely before any state mutation. */
export async function parseImportText(text: string): Promise<ImportPreview> {
  if (typeof text !== 'string' || text.length === 0) throw new ImportError('empty', 'The selected file is empty.');
  if (text.length > MAX_IMPORT_BYTES) {
    throw new ImportError('too_large', `Import files must be ${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} MB or smaller.`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('malformed_json', 'This is not valid JSON. Choose a Signal backup file.');
  }
  if (!isRecord(raw)) throw new ImportError('envelope', 'The import file must contain a JSON object.');
  if (raw.format !== EXPORT_FORMAT) {
    throw new ImportError('format', 'This file is not a Signal backup (missing signal-export format marker).');
  }
  if (raw.version !== EXPORT_VERSION) {
    throw new ImportError('version', `Unsupported Signal backup version. This copy of Signal reads version ${EXPORT_VERSION}.`);
  }
  const document = raw.document;
  const rawAssets = raw.assets;
  if (!isRecord(document) || !Array.isArray(rawAssets)) {
    throw new ImportError('envelope', 'The backup is missing its document or assets list.');
  }
  if (rawAssets.length > 2000) throw new ImportError('too_many_assets', 'The backup contains too many image records.');

  // Size cap on embedded payloads BEFORE any decoding.
  let declaredDataLength = 0;
  const payloadById = new Map<string, Record<string, unknown>>();
  for (const item of rawAssets) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.dataUrl !== 'string') {
      throw new ImportError('asset_shape', 'Each embedded image must include an ID and a base64 data URL.');
    }
    if (payloadById.has(item.id)) throw new ImportError('asset_duplicate', 'The backup contains duplicate embedded image IDs.');
    declaredDataLength += item.dataUrl.length;
    if (declaredDataLength > MAX_DATA_URL_BUDGET) {
      throw new ImportError('too_large', 'Embedded images exceed the 30 MB total image limit before decoding.');
    }
    payloadById.set(item.id, item);
  }

  const preIssues = validateAppState(document);
  if (preIssues.length > 0) {
    throw new ImportError('invalid_document', `The backup failed validation: ${preIssues[0].message}`, preIssues);
  }
  const typedDocument = document as unknown as AppState;
  const assetRecords: AssetRecord[] = [];
  let totalBytes = 0;
  for (const meta of typedDocument.assets) {
    const embedded = payloadById.get(meta.id);
    if (!embedded) throw new ImportError('asset_missing', 'A card references an image that is not included in the backup.');
    let record: AssetRecord;
    try {
      record = await validateImportedImage(meta.id, meta.name, embedded.dataUrl);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'The image could not be decoded.';
      throw new ImportError('asset_invalid', `Image "${meta.name}" is invalid: ${detail}`);
    }
    totalBytes += record.size;
    if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      throw new ImportError('too_large', 'Embedded images exceed the 30 MB total image limit.');
    }
    assetRecords.push(record);
  }

  const normalizedDocument: AppState = {
    ...typedDocument,
    assets: assetRecords.map(({ blob: _blob, ...meta }) => meta),
    stage: { active: false, source: null },
  };
  const postIssues = validateAppState(normalizedDocument);
  if (postIssues.length > 0) {
    throw new ImportError('invalid_document', `The backup failed validation after decoding images: ${postIssues[0].message}`, postIssues);
  }

  const warnings: ImportWarning[] = [];
  for (const card of normalizedDocument.cards) {
    const missing: ImportWarningField[] = [];
    if (!card.title.en.trim()) missing.push('titleEn');
    if (!card.title.zh.trim()) missing.push('titleZh');
    if (!card.instruction.en.trim()) missing.push('instructionEn');
    if (!card.instruction.zh.trim()) missing.push('instructionZh');
    if (missing.length > 0) {
      warnings.push({ cardId: card.id, title: card.title.en || card.title.zh || card.id, missing });
    }
  }

  return {
    document: normalizedDocument,
    assets: assetRecords,
    counts: {
      cards: normalizedDocument.cards.length,
      routines: normalizedDocument.routines.length,
      shortcuts: normalizedDocument.shortcuts.length,
      assets: assetRecords.length,
    },
    warnings,
  };
}

/**
 * Merge policy: every incoming card, routine and image gets a fresh stable ID;
 * all internal references are remapped. Shortcut keys already used locally are
 * kept by the local document. The caller validates the resulting state again.
 */
export function mergeImportedState(
  current: AppState,
  incoming: AppState,
  incomingAssets: AssetRecord[],
): { state: AppState; assets: AssetRecord[] } {
  if (current.cards.length + incoming.cards.length > MAX_CARDS) {
    throw new ImportError('cards_limit', `Merging would exceed the ${MAX_CARDS}-card limit. Use Replace instead, or remove cards first.`);
  }
  if (current.routines.length + incoming.routines.length > MAX_ROUTINES) {
    throw new ImportError('routines_limit', `Merging would exceed the ${MAX_ROUTINES}-routine limit. Use Replace instead, or remove routines first.`);
  }

  const cardIdMap = new Map<string, string>();
  const assetIdMap = new Map<string, string>();

  const newAssets: AssetRecord[] = incomingAssets.map((asset) => {
    const id = makeId('asset');
    assetIdMap.set(asset.id, id);
    return { ...asset, id };
  });

  const newCards: Card[] = incoming.cards.map((card) => {
    const id = makeId('card');
    cardIdMap.set(card.id, id);
    const copy: Card = {
      ...card,
      id,
      title: { ...card.title },
      instruction: { ...card.instruction },
    };
    if (card.assetId) copy.assetId = assetIdMap.get(card.assetId) ?? card.assetId;
    else delete copy.assetId;
    return copy;
  });

  const newRoutines: Routine[] = incoming.routines.map((routine) => ({
    id: makeId('routine'),
    title: routine.title,
    cardIds: routine.cardIds.map((cardId) => cardIdMap.get(cardId) as string),
  }));

  const usedKeys = new Set(current.shortcuts.map((shortcut) => shortcut.key));
  const newShortcuts: Shortcut[] = [];
  for (const shortcut of incoming.shortcuts) {
    if (usedKeys.has(shortcut.key)) continue;
    const cardId = cardIdMap.get(shortcut.cardId);
    if (!cardId) continue;
    usedKeys.add(shortcut.key);
    newShortcuts.push({ key: shortcut.key, cardId });
  }

  const newFavourites = [
    ...current.favourites,
    ...incoming.favourites.map((cardId) => cardIdMap.get(cardId)).filter((id): id is string => Boolean(id)),
  ];

  const mergedAssetsMeta: AssetMeta[] = [
    ...current.assets,
    ...newAssets.map(({ blob: _blob, ...meta }) => meta),
  ];

  const state: AppState = {
    ...current,
    revision: current.revision + 1,
    cards: [...current.cards, ...newCards],
    routines: [...current.routines, ...newRoutines],
    shortcuts: [...current.shortcuts, ...newShortcuts],
    favourites: [...new Set(newFavourites)],
    assets: mergedAssetsMeta,
  };
  const issues = validateAppState(state);
  if (issues.length > 0) {
    throw new ImportError('invalid_merge', `The merged document failed validation: ${issues[0].message}`, issues);
  }
  return { state, assets: newAssets };
}

export function replaceWithImportedState(
  current: AppState,
  incoming: AppState,
  incomingAssets: AssetRecord[],
): { state: AppState; assets: AssetRecord[] } {
  const state: AppState = {
    ...incoming,
    revision: current.revision + 1,
    schemaVersion: SCHEMA_VERSION,
    stage: { active: false, source: null },
  };
  const issues = validateAppState(state);
  if (issues.length > 0) {
    throw new ImportError('invalid_replace', `The replacement document failed validation: ${issues[0].message}`, issues);
  }
  return { state, assets: incomingAssets };
}
