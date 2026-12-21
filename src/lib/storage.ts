import { validateAppState, type ValidationIssue } from '../domain/validator';
import { SCHEMA_VERSION, type AppState, type AssetMeta } from '../domain/types';

export const DB_NAME = 'signal-classroom';
export const DB_VERSION = 1;
export const STATE_STORE = 'state';
export const ASSET_STORE = 'assets';
export const STATE_KEY = 'app';

export interface AssetRecord extends AssetMeta {
  blob: Blob;
}

export interface LoadedDocument {
  state: AppState | null;
  assets: AssetRecord[];
}

export class SignalValidationError extends Error {
  issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(`Signal document failed validation: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}`);
    this.name = 'SignalValidationError';
    this.issues = issues;
  }
}

export class RevisionConflictError extends Error {
  currentRevision: number;
  baseRevision: number;
  constructor(currentRevision: number, baseRevision: number) {
    super(`Another Signal tab saved a newer revision (${currentRevision}); this tab started from ${baseRevision}.`);
    this.name = 'RevisionConflictError';
    this.currentRevision = currentRevision;
    this.baseRevision = baseRevision;
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new DOMException('IndexedDB transaction aborted.', 'AbortError'));
  });
}

export function openSignalDb(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STATE_STORE)) db.createObjectStore(STATE_STORE);
      if (!db.objectStoreNames.contains(ASSET_STORE)) db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open Signal storage.'));
    request.onblocked = () => reject(new Error('Signal storage is blocked by another open tab.'));
  });
}

export async function loadDocument(db: IDBDatabase): Promise<LoadedDocument> {
  const tx = db.transaction([STATE_STORE, ASSET_STORE], 'readonly');
  const stateRequest = tx.objectStore(STATE_STORE).get(STATE_KEY);
  const assetsRequest = tx.objectStore(ASSET_STORE).getAll();
  const [state, assets] = await Promise.all([requestResult(stateRequest), requestResult(assetsRequest)]);
  await transactionDone(tx);
  return {
    state: (state as AppState | undefined) ?? null,
    assets: ((assets as AssetRecord[] | undefined) ?? []).filter(
      (asset) => asset && asset.blob && typeof asset.blob.arrayBuffer === 'function',
    ),
  };
}

export interface CommitOptions {
  /** Force-write after the teacher explicitly chooses to take over from another tab. */
  takeover?: boolean;
  /** New or replaced image records, written in the same transaction as state. */
  assets?: AssetRecord[];
}

/**
 * Transactional compare-and-set write. The state row is read and written inside
 * one readwrite transaction, so a second tab cannot silently overwrite a newer
 * revision unless the teacher explicitly takes over.
 */
export async function commitDocument(
  db: IDBDatabase,
  candidate: AppState,
  baseRevision: number,
  options: CommitOptions = {},
): Promise<AppState> {
  const issues = validateAppState(candidate);
  if (issues.length > 0) throw new SignalValidationError(issues);

  const tx = db.transaction([STATE_STORE, ASSET_STORE], 'readwrite');
  const stateStore = tx.objectStore(STATE_STORE);
  const assetStore = tx.objectStore(ASSET_STORE);
  let stored: AppState | null = null;
  let storedRevision = 0;

  try {
    stored = ((await requestResult(stateStore.get(STATE_KEY))) as AppState | undefined) ?? null;
    storedRevision = stored && Number.isInteger(stored.revision) ? stored.revision : 0;
    if (!options.takeover && storedRevision !== baseRevision) {
      throw new RevisionConflictError(storedRevision, baseRevision);
    }
    const nextRevision = options.takeover
      ? Math.max(candidate.revision, storedRevision + 1)
      : Math.max(candidate.revision, storedRevision + 1);
    const toStore: AppState = { ...candidate, schemaVersion: SCHEMA_VERSION, revision: nextRevision };
    stateStore.put(toStore, STATE_KEY);

    for (const asset of options.assets ?? []) {
      assetStore.put(asset);
    }

    // Remove image rows no longer referenced by a card or by the immutable display snapshot.
    const referenced = new Set<string>();
    for (const card of toStore.cards) if (card.assetId) referenced.add(card.assetId);
    if (toStore.display.cardSnapshot?.assetId) referenced.add(toStore.display.cardSnapshot.assetId);
    const existingAssets = (await requestResult(assetStore.getAll())) as AssetRecord[];
    for (const asset of existingAssets) {
      if (!referenced.has(asset.id)) assetStore.delete(asset.id);
    }

    await transactionDone(tx);
    return toStore;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Transaction may already be aborted by the failed request.
    }
    throw error;
  }
}

export async function clearDocument(db: IDBDatabase): Promise<void> {
  const tx = db.transaction([STATE_STORE, ASSET_STORE], 'readwrite');
  tx.objectStore(STATE_STORE).clear();
  tx.objectStore(ASSET_STORE).clear();
  await transactionDone(tx);
}

export async function replaceDocument(
  db: IDBDatabase,
  state: AppState,
  assets: AssetRecord[],
): Promise<AppState> {
  const issues = validateAppState(state);
  if (issues.length > 0) throw new SignalValidationError(issues);
  const tx = db.transaction([STATE_STORE, ASSET_STORE], 'readwrite');
  const stateStore = tx.objectStore(STATE_STORE);
  const assetStore = tx.objectStore(ASSET_STORE);
  try {
    const current = (await requestResult(stateStore.get(STATE_KEY))) as AppState | undefined;
    const nextRevision = Math.max(state.revision, (current?.revision ?? 0) + 1);
    const toStore: AppState = { ...state, revision: nextRevision };
    stateStore.put(toStore, STATE_KEY);
    assetStore.clear();
    for (const asset of assets) assetStore.put(asset);
    await transactionDone(tx);
    return toStore;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // ignore
    }
    throw error;
  }
}

/** Test helper: in-memory Blob + record creation. */
export function makeAssetRecord(meta: AssetMeta, blob: Blob): AssetRecord {
  return { ...meta, blob };
}
