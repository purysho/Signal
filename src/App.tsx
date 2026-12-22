import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardEditor, type CardSavePayload } from './components/CardEditor';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HelpDialog } from './components/HelpDialog';
import { SignalLogo } from './components/Icon';
import { ImportDialog, type ImportMode } from './components/ImportDialog';
import { LibraryView } from './components/LibraryView';
import { PrintSheet } from './components/PrintSheet';
import { RoutinesView } from './components/RoutinesView';
import { SettingsView } from './components/SettingsView';
import { StageOverlay } from './components/StageOverlay';
import { StageTab } from './components/StageTab';
import { Toast, type ToastMessage } from './components/Toast';
import { createDemoState, createInitialState } from './domain/builtins';
import { signalReducer } from './domain/reducer';
import {
  APP_VERSION,
  MAX_IMPORT_BYTES,
  type AppState,
  type Card,
  type LanguageDisplay,
  type Locale,
  type PublicFrame,
  type Routine,
  type ShortcutKey,
  type SignalAction,
} from './domain/types';
import { projectDisplayFrame, validateAppState } from './domain/validator';
import { useProjector } from './hooks/useProjector';
import { useWriterLock } from './hooks/useWriterLock';
import { totalAssetBytes } from './lib/assets';
import {
  buildAssetDataUrls,
  displayIssues,
  downloadBlob,
  exportDisplayPng,
  exportRoutinePngs,
  preflightFrame,
  RoutineExportError,
} from './lib/exportPng';
import {
  clearDocument,
  commitDocument,
  loadDocument,
  openSignalDb,
  replaceDocument,
  RevisionConflictError,
  SignalValidationError,
  type AssetRecord,
} from './lib/storage';
import {
  buildBackup,
  ImportError,
  mergeImportedState,
  parseImportText,
  replaceWithImportedState,
  type ImportPreview,
} from './lib/transfer';
import { translate, type TranslationKey } from './locales';

type View = 'library' | 'routines' | 'stage' | 'settings';

type ConfirmState =
  | { kind: 'deleteCard'; cardId: string }
  | { kind: 'deleteRoutine'; routineId: string }
  | { kind: 'clearData' }
  | { kind: 'loadDemo' };

interface ImportState {
  fileName: string;
  preview: ImportPreview | null;
  error: { code: string; message: string } | null;
  loading: boolean;
  busy: boolean;
}

interface SaveJob {
  state: AppState;
  asset: AssetRecord | null;
}

const NAV_ITEMS: { view: View; labelKey: TranslationKey }[] = [
  { view: 'library', labelKey: 'nav.cards' },
  { view: 'routines', labelKey: 'nav.routines' },
  { view: 'stage', labelKey: 'nav.stage' },
  { view: 'settings', labelKey: 'nav.settings' },
];

const NEXT_LANGUAGE: Record<LanguageDisplay, LanguageDisplay> = { en: 'zh', zh: 'both', both: 'en' };

function preferredLocale(): Locale {
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) return 'zh-Hans';
  return 'en-GB';
}

function freshInitialState(): AppState {
  const base = createInitialState();
  const locale = preferredLocale();
  return locale === base.settings.locale ? base : { ...base, settings: { locale } };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function cardContentKey(card: Card): string {
  return JSON.stringify([
    card.title.en,
    card.title.zh,
    card.instruction.en,
    card.instruction.zh,
    card.iconId,
    card.volume ?? null,
    card.assetId ?? null,
  ]);
}

function scrollToTop(): void {
  try {
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch {
    // Non-visual environments do not implement scrolling.
  }
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<View>('library');
  const [assetRecords, setAssetRecords] = useState<AssetRecord[]>([]);
  const [assetDataUrls, setAssetDataUrls] = useState<ReadonlyMap<string, string>>(new Map());
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{
    cardId: string | null;
    /** When opened from Routines: add the new card to this routine, or use it as the first card when null. */
    routineIntent?: { routineId: string | null } | null;
  } | null>(null);
  const [suggestedFirstCardId, setSuggestedFirstCardId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [importState, setImportState] = useState<ImportState | null>(null);
  const [exportProgress, setExportProgress] = useState<{ routineId: string; current: number; total: number } | null>(null);
  const [exportingDisplay, setExportingDisplay] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [printJob, setPrintJob] = useState<{ frames: PublicFrame[]; title: string } | null>(null);
  const [restoredPaused, setRestoredPaused] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dbRef = useRef<IDBDatabase | null>(null);
  const stateRef = useRef<AppState | null>(null);
  const assetRecordsRef = useRef<AssetRecord[]>([]);
  const dataUrlsRef = useRef<ReadonlyMap<string, string>>(new Map());
  const baseRevisionRef = useRef(0);
  const pendingRef = useRef<SaveJob | null>(null);
  const savingRef = useRef(false);
  const forceTakeoverRef = useRef(false);
  const conflictJobRef = useRef<SaveJob | null>(null);
  const conflictOpenRef = useRef(false);
  const saveErrorRef = useRef<string | null>(null);
  const reloadAfterTakeoverRef = useRef(false);
  const writerRef = useRef(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const toastCounterRef = useRef(0);
  const importRequestRef = useRef(0);

  const { isWriter, acquiring, waitingForTakeover, takeOver } = useWriterLock();
  writerRef.current = isWriter;
  conflictOpenRef.current = conflictOpen;

  const locale: Locale = state?.settings.locale ?? 'en-GB';
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(localeRef.current, key, params),
    [],
  );

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, message, tone });
  }, []);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const setSaveErrorBoth = useCallback((value: string | null) => {
    saveErrorRef.current = value;
    setSaveError(value);
  }, []);

  // Rebuild displayable data URLs whenever the asset records change.
  useEffect(() => {
    let cancelled = false;
    buildAssetDataUrls(assetRecords)
      .then((map) => {
        if (cancelled) return;
        dataUrlsRef.current = map;
        setAssetDataUrls(map);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [assetRecords]);

  const applyDocument = useCallback((next: AppState, records: AssetRecord[]) => {
    stateRef.current = next;
    setState(next);
    assetRecordsRef.current = records;
    setAssetRecords(records);
  }, []);

  const reloadFromSaved = useCallback(async () => {
    const db = dbRef.current;
    if (!db) return;
    try {
      const doc = await loadDocument(db);
      if (doc.state && validateAppState(doc.state).length === 0) {
        const records = doc.assets.filter((asset) => doc.state?.assets.some((meta) => meta.id === asset.id));
        baseRevisionRef.current = doc.state.revision;
        applyDocument(doc.state, records);
        if (doc.state.stage.active) setRestoredPaused(true);
      } else {
        baseRevisionRef.current = 0;
        applyDocument(freshInitialState(), []);
      }
    } catch (error) {
      showToastRef.current(
        translate(localeRef.current, 'error.storageBody') + ' ' + (error instanceof Error ? error.message : ''),
        'error',
      );
    }
  }, [applyDocument]);

  /**
   * Serialises IndexedDB commits. Each commit is compare-and-set against the
   * last revision this tab knows was stored; an external writer surfaces the
   * conflict dialog instead of being silently overwritten.
   */
  const flushSave = useCallback(async () => {
    if (savingRef.current) return;
    const db = dbRef.current;
    if (!db || !writerRef.current) return;
    savingRef.current = true;
    try {
      while (writerRef.current && pendingRef.current) {
        const job = pendingRef.current;
        const takeover = forceTakeoverRef.current;
        setSaveStatus('saving');
        try {
          const stored = await commitDocument(db, job.state, baseRevisionRef.current, {
            takeover,
            assets: job.asset ? [job.asset] : [],
          });
          baseRevisionRef.current = stored.revision;
          forceTakeoverRef.current = false;
          if (pendingRef.current === job) pendingRef.current = null;
          setSaveStatus('saved');
          if (saveErrorRef.current) {
            saveErrorRef.current = null;
            setSaveError(null);
            showToastRef.current(translate(localeRef.current, 'toast.savedRetryOk'), 'success');
          }
        } catch (error) {
          if (error instanceof RevisionConflictError) {
            conflictJobRef.current = job;
            setConflictOpen(true);
            setSaveStatus('error');
            setSaveErrorBoth(translate(localeRef.current, 'error.conflictBody'));
            break;
          }
          if (error instanceof SignalValidationError) {
            if (pendingRef.current === job) pendingRef.current = null;
            setSaveStatus('error');
            setSaveErrorBoth(
              translate(localeRef.current, 'error.validationBody', {
                message: error.issues[0]?.message ?? error.message,
              }),
            );
            showToastRef.current(translate(localeRef.current, 'error.validationTitle'), 'error');
            break;
          }
          setSaveStatus('error');
          const detail = error instanceof Error ? error.message : String(error);
          setSaveErrorBoth(`${translate(localeRef.current, 'error.storageBody')} (${detail})`);
          break;
        }
      }
    } finally {
      savingRef.current = false;
    }
  }, [setSaveErrorBoth]);

  // Hydrate from IndexedDB once at start-up; fall back to in-memory use if storage is unavailable.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = await openSignalDb();
        if (cancelled) {
          db.close();
          return;
        }
        dbRef.current = db;
        const doc = await loadDocument(db);
        if (cancelled) return;
        if (doc.state && validateAppState(doc.state).length === 0) {
          const records = doc.assets.filter((asset) => doc.state?.assets.some((meta) => meta.id === asset.id));
          baseRevisionRef.current = doc.state.revision;
          applyDocument(doc.state, records);
          if (doc.state.stage.active) {
            setRestoredPaused(true);
            window.setTimeout(() => {
              if (!cancelled) {
                showToastRef.current(translate(doc.state!.settings.locale, 'stage.pausedAfterReload'), 'info');
              }
            }, 120);
          }
        } else {
          baseRevisionRef.current = 0;
          applyDocument(freshInitialState(), []);
        }
      } catch (error) {
        if (cancelled) return;
        dbRef.current = null;
        applyDocument(freshInitialState(), []);
        setSaveStatus('error');
        setSaveErrorBoth(
          `${translate(localeRef.current, 'error.storageBody')} (${error instanceof Error ? error.message : 'Storage unavailable'})`,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyDocument, setSaveErrorBoth]);

  // Close the database when the app unmounts.
  useEffect(() => {
    return () => {
      dbRef.current?.close();
      dbRef.current = null;
    };
  }, []);

  // When this tab becomes the writer (first acquire, banner takeover or conflict takeover), resume saving.
  useEffect(() => {
    writerRef.current = isWriter;
    if (!isWriter) return;
    if (reloadAfterTakeoverRef.current) {
      reloadAfterTakeoverRef.current = false;
      pendingRef.current = null;
      forceTakeoverRef.current = false;
      void reloadFromSaved();
      return;
    }
    if (pendingRef.current) void flushSave();
  }, [isWriter, flushSave, reloadFromSaved]);

  const dispatch = useCallback(
    (action: SignalAction) => {
      const current = stateRef.current;
      if (!current || !writerRef.current) return;
      const next = signalReducer(current, action);
      if (next === current) return;
      if (
        action.type === 'SHOW_CARD' ||
        action.type === 'SHOW_BLANK' ||
        action.type === 'CLEAR_DISPLAY' ||
        action.type === 'PRESENT_ROUTINE' ||
        action.type === 'STAGE_NEXT' ||
        action.type === 'STAGE_PREV' ||
        action.type === 'STAGE_JUMP' ||
        action.type === 'STAGE_EXIT'
      ) {
        setRestoredPaused(false);
      }
      stateRef.current = next;
      setState(next);
      pendingRef.current = { state: next, asset: pendingRef.current?.asset ?? null };
      void flushSave();
    },
    [flushSave],
  );

  /** Applies a state that includes a freshly processed image, committing state + blob together. */
  const commitStateWithAsset = useCallback(
    (next: AppState, asset: AssetRecord | null) => {
      stateRef.current = next;
      setState(next);
      pendingRef.current = { state: next, asset };
      void flushSave();
    },
    [flushSave],
  );

  // ----- Derived display state -----
  const liveProjection = useMemo(
    () => (state ? projectDisplayFrame(state.display, assetDataUrls) : { frame: null, issues: [] }),
    [state, assetDataUrls],
  );
  const liveFrame = liveProjection.frame;
  const frameIssues = useMemo(() => liveProjection.issues.map((issue) => issue.message), [liveProjection]);
  const fitStatus = useMemo(() => (liveFrame ? preflightFrame(liveFrame) : null), [liveFrame]);

  const projector = useProjector(liveFrame, () => {
    showToastRef.current(translate(localeRef.current, 'stage.projectorDisconnected'), 'info');
  });
  const projectorStatus = projector.status;
  const overlayVisible = Boolean(state?.stage.active) && projectorStatus !== 'open';

  const snapshot = state?.display.cardSnapshot ?? null;
  const snapshotOutdated = useMemo(() => {
    if (!state || !snapshot) return false;
    const currentCard = state.cards.find((card) => card.id === snapshot.id);
    return Boolean(currentCard) && cardContentKey(currentCard as Card) !== cardContentKey(snapshot);
  }, [state, snapshot]);

  const stageSource = state?.stage.source ?? null;
  const stageRoutine: Routine | null = useMemo(() => {
    if (!state || !stageSource || stageSource.type !== 'routine') return null;
    return state.routines.find((routine) => routine.id === stageSource.routineId) ?? null;
  }, [state, stageSource]);
  const stageRoutineIndex = stageSource?.type === 'routine' ? stageSource.index : -1;

  // ----- Actions -----
  const handleShowCard = useCallback(
    (cardId: string) => {
      dispatch({ type: 'SHOW_CARD', cardId });
      if (projectorStatus === 'open') setView('stage');
      else scrollToTop();
    },
    [dispatch, projectorStatus],
  );

  const handleToggleFavourite = useCallback((cardId: string) => dispatch({ type: 'TOGGLE_FAVOURITE', cardId }), [dispatch]);

  const handleEditCard = useCallback((cardId: string | null) => setEditor({ cardId }), []);

  // Opens the card editor for a teacher-made card started from Routines.
  const handleCreateCustomCard = useCallback((routineId: string | null) => {
    setEditor({ cardId: null, routineIntent: { routineId } });
  }, []);

  const handleCardSave = useCallback(
    (payload: CardSavePayload) => {
      const current = stateRef.current;
      if (!current || !writerRef.current) return;
      let next = current;
      const { card, pendingAsset, shortcutKey } = payload;
      if (pendingAsset) {
        const meta = {
          id: pendingAsset.id,
          name: pendingAsset.name,
          mime: pendingAsset.mime,
          size: pendingAsset.size,
          width: pendingAsset.width,
          height: pendingAsset.height,
        };
        next = signalReducer(next, { type: 'ADD_ASSET', asset: meta });
      }
      const exists = next.cards.some((item) => item.id === card.id);
      if (exists) {
        next = signalReducer(next, {
          type: 'UPDATE_CARD',
          cardId: card.id,
          patch: {
            title: card.title,
            instruction: card.instruction,
            iconId: card.iconId,
            volume: card.volume ?? null,
            assetId: card.assetId ?? null,
          },
        });
      } else {
        next = signalReducer(next, { type: 'ADD_CARD', card });
      }
      if (next === current) return;
      const savedShortcut = shortcutKey ?? null;
      const existingShortcutKey = next.shortcuts.find((item) => item.cardId === card.id)?.key ?? null;
      if (savedShortcut) {
        next = signalReducer(next, { type: 'ASSIGN_SHORTCUT', key: savedShortcut, cardId: card.id });
      } else if (existingShortcutKey) {
        next = signalReducer(next, { type: 'ASSIGN_SHORTCUT', key: existingShortcutKey, cardId: null });
      }
      // A brand-new card created from Routines is wired into the routine straight away.
      const intent = !exists ? editor?.routineIntent ?? null : null;
      let addedToRoutine = false;
      if (intent) {
        if (intent.routineId) {
          if (next.routines.some((routine) => routine.id === intent.routineId && !routine.cardIds.includes(card.id))) {
            const withStep = signalReducer(next, { type: 'ADD_CARD_TO_ROUTINE', routineId: intent.routineId, cardId: card.id });
            if (withStep !== next) {
              next = withStep;
              addedToRoutine = true;
            }
          }
        } else {
          setSuggestedFirstCardId(card.id);
        }
      }
      setEditor(null);
      if (pendingAsset) {
        const newRecords = [...assetRecordsRef.current.filter((asset) => asset.id !== pendingAsset.id), pendingAsset];
        assetRecordsRef.current = newRecords;
        setAssetRecords(newRecords);
      }
      commitStateWithAsset(next, pendingAsset);
      showToast(t(addedToRoutine ? 'toast.cardSavedToRoutine' : 'toast.cardSaved'), 'success');
    },
    [commitStateWithAsset, editor, showToast, t],
  );

  const handleRequestDeleteCard = useCallback((cardId: string) => setConfirm({ kind: 'deleteCard', cardId }), []);

  // ----- Import -----
  const handleImportFile = useCallback(async (file: File) => {
    if (!writerRef.current) return;
    const requestId = importRequestRef.current + 1;
    importRequestRef.current = requestId;
    const fileName = file.name || 'backup.json';
    setImportState({ fileName, preview: null, error: null, loading: true, busy: false });
    if (file.size > MAX_IMPORT_BYTES) {
      setImportState({
        fileName,
        preview: null,
        error: { code: 'too_large', message: t('import.errors.too_large') },
        loading: false,
        busy: false,
      });
      return;
    }
    try {
      const text = await file.text();
      const preview = await parseImportText(text);
      if (importRequestRef.current !== requestId) return;
      setImportState({ fileName, preview, error: null, loading: false, busy: false });
    } catch (error) {
      if (importRequestRef.current !== requestId) return;
      const code = error instanceof ImportError ? error.code : 'generic';
      setImportState({
        fileName,
        preview: null,
        error: { code, message: error instanceof Error ? error.message : 'Import failed.' },
        loading: false,
        busy: false,
      });
    }
  }, [t]);

  const handleConfirmImport = useCallback(
    async (mode: ImportMode) => {
      const current = stateRef.current;
      const currentImport = importState;
      const preview = currentImport?.preview;
      if (!current || !preview || !currentImport || !writerRef.current) return;
      setImportState({ ...currentImport, busy: true });
      try {
        const db = dbRef.current;
        if (!db) throw new ImportError('generic', 'Storage is unavailable, so the import cannot be saved.');
        if (mode === 'merge') {
          const merged = mergeImportedState(current, preview.document, preview.assets);
          const stored = await commitDocument(db, merged.state, baseRevisionRef.current, { assets: merged.assets });
          baseRevisionRef.current = stored.revision;
          pendingRef.current = null;
          const records = [...assetRecordsRef.current, ...merged.assets];
          applyDocument(stored, records);
          setImportState(null);
          showToast(t('import.successMerge'), 'success');
        } else {
          // Safety backup of the current board downloads BEFORE anything is replaced.
          const backup = await buildBackup(current, assetRecordsRef.current);
          downloadBlob(new Blob([backup.json], { type: 'application/json' }), backup.filename);
          const replaced = replaceWithImportedState(current, preview.document, preview.assets);
          const stored = await replaceDocument(db, replaced.state, replaced.assets);
          baseRevisionRef.current = stored.revision;
          pendingRef.current = null;
          conflictJobRef.current = null;
          setConflictOpen(false);
          forceTakeoverRef.current = false;
          setSaveErrorBoth(null);
          setSaveStatus('saved');
          setRestoredPaused(false);
          setSelectedRoutineId(null);
          setExportProgress(null);
          applyDocument(stored, replaced.assets);
          setImportState(null);
          showToast(t('import.successReplace'), 'success');
        }
      } catch (error) {
        const code = error instanceof ImportError ? error.code : 'generic';
        setImportState({
          ...currentImport,
          error: { code, message: error instanceof Error ? error.message : 'Import failed.' },
          busy: false,
        });
      }
    },
    [applyDocument, importState, setSaveErrorBoth, showToast, t],
  );

  // ----- Backup, demo, clear -----
  const handleExportBackup = useCallback(async () => {
    const current = stateRef.current;
    if (!current || backupBusy) return;
    setBackupBusy(true);
    try {
      const backup = await buildBackup(current, assetRecordsRef.current);
      downloadBlob(new Blob([backup.json], { type: 'application/json' }), backup.filename);
      showToast(t('settings.backupExported', { filename: backup.filename }), 'success');
    } catch (error) {
      showToast(t('settings.backupFailed', { message: error instanceof Error ? error.message : 'Unknown error' }), 'error');
    } finally {
      setBackupBusy(false);
    }
  }, [backupBusy, showToast, t]);

  const handleLoadDemo = useCallback(() => {
    const current = stateRef.current;
    if (!current || !writerRef.current) return;
    const demo = createDemoState(current.settings.locale);
    const next: AppState = { ...demo, revision: current.revision + 1 };
    stateRef.current = next;
    setState(next);
    setSelectedRoutineId(next.routines[0]?.id ?? null);
    setConfirm(null);
    pendingRef.current = { state: next, asset: null };
    void flushSave();
    showToast(t('toast.demoLoaded'), 'success');
  }, [flushSave, showToast, t]);

  const handleClearData = useCallback(async () => {
    const db = dbRef.current;
    const current = stateRef.current;
    if (!current || !writerRef.current) return;
    setConfirm(null);
    pendingRef.current = null;
    conflictJobRef.current = null;
    forceTakeoverRef.current = false;
    setConflictOpen(false);
    setSaveErrorBoth(null);
    try {
      if (db) await clearDocument(db);
      baseRevisionRef.current = 0;
      const fresh = freshInitialState();
      fresh.settings.locale = current.settings.locale;
      applyDocument(fresh, []);
      setSelectedRoutineId(null);
      setExportProgress(null);
      setRestoredPaused(false);
      setSaveStatus('saved');
      showToast(t('toast.dataCleared'), 'success');
    } catch (error) {
      setSaveStatus('error');
      setSaveErrorBoth(
        `${translate(localeRef.current, 'error.storageBody')} (${error instanceof Error ? error.message : 'Unknown error'})`,
      );
    }
  }, [applyDocument, setSaveErrorBoth, showToast, t]);

  // ----- Save conflict / retry -----
  const handleConflictTakeover = useCallback(() => {
    const job = conflictJobRef.current ?? pendingRef.current;
    setConflictOpen(false);
    conflictJobRef.current = null;
    setSaveErrorBoth(null);
    if (!job) {
      void reloadFromSaved();
      return;
    }
    pendingRef.current = job;
    forceTakeoverRef.current = true;
    takeOver();
    void flushSave();
  }, [flushSave, reloadFromSaved, setSaveErrorBoth, takeOver]);

  const handleConflictReload = useCallback(() => {
    setConflictOpen(false);
    conflictJobRef.current = null;
    pendingRef.current = null;
    forceTakeoverRef.current = false;
    setSaveErrorBoth(null);
    void reloadFromSaved().then(() => setSaveStatus('saved'));
  }, [reloadFromSaved, setSaveErrorBoth]);

  const handleRetrySave = useCallback(async () => {
    try {
      if (!dbRef.current) dbRef.current = await openSignalDb();
    } catch (error) {
      setSaveStatus('error');
      setSaveErrorBoth(
        `${translate(localeRef.current, 'error.storageBody')} (${error instanceof Error ? error.message : 'Storage unavailable'})`,
      );
      return;
    }
    const current = stateRef.current;
    if (!current) return;
    if (!pendingRef.current) pendingRef.current = { state: current, asset: null };
    await flushSave();
  }, [flushSave, setSaveErrorBoth]);

  const handleTakeOverFromBanner = useCallback(() => {
    if (isWriter) return;
    reloadAfterTakeoverRef.current = true;
    takeOver();
  }, [isWriter, takeOver]);

  // ----- Export, print, projector, fullscreen -----
  const handleExportPng = useCallback(async () => {
    const current = stateRef.current;
    if (!current || exportingDisplay) return;
    if (!current.display.cardSnapshot && !current.display.blank) {
      showToast(t('stage.exportNoCard'), 'error');
      return;
    }
    const issues = displayIssues(current.display, dataUrlsRef.current);
    if (issues.length > 0) {
      showToast(t('stage.exportBlocked', { message: issues[0].message }), 'error');
      return;
    }
    setExportingDisplay(true);
    try {
      const file = await exportDisplayPng(current.display, assetRecordsRef.current, current.settings.locale);
      showToast(t('stage.exported', { filename: file.filename }), 'success');
    } catch (error) {
      showToast(t('stage.exportBlocked', { message: error instanceof Error ? error.message : 'Unknown error' }), 'error');
    } finally {
      setExportingDisplay(false);
    }
  }, [exportingDisplay, showToast, t]);

  const handleExportRoutine = useCallback(
    async (routineId: string) => {
      const current = stateRef.current;
      const routine = current?.routines.find((item) => item.id === routineId);
      if (!current || !routine) return;
      setExportProgress({ routineId, current: 0, total: routine.cardIds.length });
      try {
        const files = await exportRoutinePngs(routine, current, assetRecordsRef.current, current.settings.locale, (step, total) => {
          setExportProgress({ routineId, current: step, total });
        });
        showToast(t('routines.exportDone', { count: files.length }), 'success');
      } catch (error) {
        if (error instanceof RoutineExportError) {
          showToast(t('routines.exportBlocked', { title: error.cardTitle, message: error.message }), 'error');
        } else {
          showToast(t('stage.exportBlocked', { message: error instanceof Error ? error.message : 'Unknown error' }), 'error');
        }
      } finally {
        setExportProgress(null);
      }
    },
    [showToast, t],
  );

  const startPrint = useCallback((frames: PublicFrame[], title: string) => {
    if (frames.length === 0) return;
    setPrintJob({ frames, title });
  }, []);

  // Once the print sheet has rendered, open the browser print dialog.
  useEffect(() => {
    if (!printJob) return undefined;
    let cleared = false;
    const clear = () => {
      if (cleared) return;
      cleared = true;
      setPrintJob(null);
    };
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // Printing is not available in this environment.
      }
      window.setTimeout(clear, 400);
    }, 100);
    window.addEventListener('afterprint', clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', clear);
    };
  }, [printJob]);

  const handlePrintDisplay = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    const projection = projectDisplayFrame(current.display, dataUrlsRef.current);
    if (projection.issues.length > 0 || !projection.frame) {
      showToast(
        t('stage.exportBlocked', { message: projection.issues[0]?.message ?? t('stage.exportNoCard') }),
        'error',
      );
      return;
    }
    const preflight = preflightFrame(projection.frame);
    if (!preflight.ok) {
      showToast(t('stage.exportBlocked', { message: preflight.message ?? '' }), 'error');
      return;
    }
    startPrint([projection.frame], t('print.title'));
  }, [showToast, startPrint, t]);

  const handlePrintRoutine = useCallback(
    (routineId: string) => {
      const current = stateRef.current;
      const routine = current?.routines.find((item) => item.id === routineId);
      if (!current || !routine) return;
      const frames: PublicFrame[] = [];
      const seen = new Set<string>();
      for (const cardId of routine.cardIds) {
        if (seen.has(cardId)) continue;
        seen.add(cardId);
        const card = current.cards.find((item) => item.id === cardId);
        if (!card) continue;
        const projection = projectDisplayFrame(
          { ...current.display, cardSnapshot: card, blank: false, revision: 0 },
          dataUrlsRef.current,
        );
        const cardTitle = card.title.en || card.title.zh || card.id;
        if (projection.issues.length > 0 || !projection.frame) {
          showToast(
            t('routines.exportBlocked', { title: cardTitle, message: projection.issues[0]?.message ?? '' }),
            'error',
          );
          return;
        }
        const preflight = preflightFrame(projection.frame);
        if (!preflight.ok) {
          showToast(t('routines.exportBlocked', { title: cardTitle, message: preflight.message ?? '' }), 'error');
          return;
        }
        frames.push(projection.frame);
      }
      if (frames.length === 0) {
        showToast(t('routines.exportBlocked', { title: routine.title, message: t('stage.exportNoCard') }), 'error');
        return;
      }
      startPrint(frames, routine.title);
    },
    [showToast, startPrint, t],
  );

  const handleOpenProjector = useCallback(() => {
    const opened = projector.openProjector();
    if (!opened) {
      showToast(
        t(overlayVisible ? 'stage.overlayProjectorBlocked' : 'stage.projectorBlocked'),
        'error',
      );
    }
  }, [overlayVisible, projector, showToast, t]);

  const handleToggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => undefined);
        return;
      }
      const target = overlayVisible ? overlayRef.current : document.documentElement;
      const result = target?.requestFullscreen?.();
      if (result && typeof result.catch === 'function') {
        result.catch(() => showToast(t('stage.fullscreenUnavailable'), 'error'));
      } else if (!target?.requestFullscreen) {
        showToast(t('stage.fullscreenUnavailable'), 'error');
      }
    } catch {
      showToast(t('stage.fullscreenUnavailable'), 'error');
    }
  }, [overlayVisible, showToast, t]);

  const cycleLanguage = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    dispatch({ type: 'SET_DISPLAY_LANGUAGE', language: NEXT_LANGUAGE[current.display.language] });
  }, [dispatch]);

  const navigateStage = useCallback(
    (direction: -1 | 1) => {
      dispatch({ type: direction === 1 ? 'STAGE_NEXT' : 'STAGE_PREV' });
    },
    [dispatch],
  );

  const exitOverlay = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    dispatch({ type: 'STAGE_EXIT' });
  }, [dispatch]);

  // ----- Keyboard shortcuts -----
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandlerRef.current = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    // Modal components own Escape and trap focus; shortcuts stay off while one is open.
    if (helpOpen || editor || confirm || importState || conflictOpen) return;

    const current = stateRef.current;
    if (!current) return;
    const key = event.key;
    const editable = writerRef.current;

    if (key === '?') {
      event.preventDefault();
      setHelpOpen(true);
      return;
    }
    if (key === 'Escape') {
      if (overlayVisible) {
        event.preventDefault();
        exitOverlay();
      }
      return;
    }
    if (key === 'f' || key === 'F') {
      event.preventDefault();
      handleToggleFullscreen();
      return;
    }
    if (!editable) return;

    if (/^[1-9]$/.test(key)) {
      const shortcut = current.shortcuts.find((item) => item.key === (key as ShortcutKey));
      const card = shortcut ? current.cards.find((item) => item.id === shortcut.cardId) : undefined;
      if (card) {
        event.preventDefault();
        handleShowCard(card.id);
      }
      return;
    }
    if (key === 'ArrowLeft' || key === 'p' || key === 'P') {
      event.preventDefault();
      navigateStage(-1);
      return;
    }
    if (key === 'ArrowRight' || key === 'n' || key === 'N') {
      event.preventDefault();
      navigateStage(1);
      return;
    }
    switch (key) {
      case 'b':
      case 'B':
        event.preventDefault();
        dispatch({ type: 'SHOW_BLANK' });
        break;
      case 'x':
      case 'X':
        event.preventDefault();
        dispatch({ type: 'CLEAR_DISPLAY' });
        break;
      case 'l':
      case 'L':
        event.preventDefault();
        cycleLanguage();
        break;
      case 'e':
      case 'E':
        event.preventDefault();
        void handleExportPng();
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // ----- Render -----
  if (!state) {
    return (
      <div className="app-loading" role="status">
        <span className="spinner" aria-hidden="true" /> Signal is getting ready…
      </div>
    );
  }

  const editingCard = editor?.cardId ? state.cards.find((card) => card.id === editor.cardId) ?? null : null;
  const editingShortcut = editor?.cardId
    ? state.shortcuts.find((shortcut) => shortcut.cardId === editor.cardId)?.key ?? null
    : null;

  const readOnly = !isWriter && !acquiring;
  const statusKey: TranslationKey = readOnly
    ? 'status.local'
    : saveStatus === 'saving'
      ? 'status.saving'
      : saveStatus === 'error'
        ? 'status.error'
        : 'status.saved';
  const statusClass = readOnly
    ? 'local'
    : saveStatus === 'saving'
      ? 'saving'
      : saveStatus === 'error'
        ? 'error'
        : 'saved';

  let confirmDialog = null;
  if (confirm?.kind === 'deleteCard') {
    const card = state.cards.find((item) => item.id === confirm.cardId);
    if (card) {
      const title = card.title.en || card.title.zh || '';
      const referencing = state.routines.filter((routine) => routine.cardIds.includes(card.id));
      const routineNames = referencing.map((routine) => routine.title).join(', ');
      const body = referencing.length > 0
        ? t('deleteCard.referencedBody', { routines: routineNames })
        : t('deleteCard.body');
      confirmDialog = (
        <ConfirmDialog
          locale={locale}
          title={t('deleteCard.title', { title })}
          body={body}
          extra={referencing.some((routine) => routine.cardIds.length === 1) ? t('deleteCard.referencedLastBody') : undefined}
          confirmLabel={t('deleteCard.confirm')}
          cancelLabel={t('deleteCard.cancel')}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'DELETE_CARD', cardId: card.id, removeFromRoutines: true });
            setConfirm(null);
            showToast(t('toast.cardDeleted'), 'success');
          }}
        />
      );
    }
  } else if (confirm?.kind === 'deleteRoutine') {
    const routine = state.routines.find((item) => item.id === confirm.routineId);
    if (routine) {
      confirmDialog = (
        <ConfirmDialog
          locale={locale}
          title={t('routines.deleteConfirmTitle', { title: routine.title })}
          body={t('routines.deleteConfirmBody')}
          confirmLabel={t('routines.deleteConfirm')}
          cancelLabel={t('routines.cancel')}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch({ type: 'DELETE_ROUTINE', routineId: routine.id });
            if (selectedRoutineId === routine.id) setSelectedRoutineId(null);
            setConfirm(null);
            showToast(t('toast.routineDeleted'), 'success');
          }}
        />
      );
    }
  } else if (confirm?.kind === 'loadDemo') {
    confirmDialog = (
      <ConfirmDialog
        locale={locale}
        title={t('settings.demoConfirmTitle')}
        body={t('settings.demoConfirmBody')}
        confirmLabel={t('settings.demoConfirm')}
        cancelLabel={t('settings.cancel')}
        onCancel={() => setConfirm(null)}
        onConfirm={handleLoadDemo}
      />
    );
  } else if (confirm?.kind === 'clearData') {
    confirmDialog = (
      <ConfirmDialog
        locale={locale}
        title={t('settings.clearConfirmTitle')}
        body={t('settings.clearConfirmBody')}
        confirmLabel={t('settings.clearConfirm')}
        cancelLabel={t('settings.cancel')}
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => void handleClearData()}
      />
    );
  }

  return (
    <>
      <div className="app-shell" data-locale={locale} data-view={view} aria-hidden={overlayVisible ? true : undefined}>
        <a className="skip-link" href="#main-content">
          {t('nav.skip')}
        </a>

        {!isWriter && (
          <div className="readonly-banner" role="status" data-testid="readonly-banner">
            <span className="readonly-banner__dot" aria-hidden="true" />
            <span className="readonly-banner__text">{t(acquiring ? 'readOnly.waiting' : 'readOnly.banner')}</span>
            {!acquiring && (
              <button
                type="button"
                className="button button--ink button--small"
                onClick={handleTakeOverFromBanner}
                disabled={waitingForTakeover}
              >
                {t('readOnly.takeover')}
              </button>
            )}
          </div>
        )}

        <header className="app-header">
          <button type="button" className="brand-button" onClick={() => setView('library')} aria-label={t('brand.home')}>
            <SignalLogo size={34} />
          </button>

          <nav className="primary-nav" aria-label={t('nav.label')}>
            {NAV_ITEMS.map((item) => (
              <button
                key={item.view}
                type="button"
                className={`primary-nav__item${view === item.view ? ' is-active' : ''}`}
                aria-current={view === item.view ? 'page' : undefined}
                onClick={() => {
                  setView(item.view);
                  scrollToTop();
                }}
              >
                <span className="primary-nav__glyph" aria-hidden="true">
                  {item.view === 'library' && (
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="2.5" y="2.5" width="6" height="6" rx="1.6" />
                      <rect x="11.5" y="2.5" width="6" height="6" rx="1.6" />
                      <rect x="2.5" y="11.5" width="6" height="6" rx="1.6" />
                      <rect x="11.5" y="11.5" width="6" height="6" rx="1.6" />
                    </svg>
                  )}
                  {item.view === 'routines' && (
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <path d="M4 5.5h12M4 10h12M4 14.5h8" />
                      <circle cx="1.8" cy="5.5" r="0.6" fill="currentColor" />
                      <circle cx="1.8" cy="10" r="0.6" fill="currentColor" />
                      <circle cx="1.8" cy="14.5" r="0.6" fill="currentColor" />
                    </svg>
                  )}
                  {item.view === 'stage' && (
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                      <rect x="2.2" y="3.5" width="15.6" height="10.5" rx="1.8" />
                      <path d="M10 14v3M7 17h6" strokeLinecap="round" />
                    </svg>
                  )}
                  {item.view === 'settings' && (
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <path d="M3 6h8M15 6h2M3 14h2M9 14h8" />
                      <circle cx="13" cy="6" r="2" />
                      <circle cx="7" cy="14" r="2" />
                    </svg>
                  )}
                </span>
                <span>{t(item.labelKey)}</span>
              </button>
            ))}
          </nav>

          <div className="header-tools">
            <span className={`save-chip save-chip--${statusClass}`} role="status" data-testid="save-status">
              <i aria-hidden="true" />
              {t(statusKey)}
            </span>
            <button
              type="button"
              className="locale-button"
              onClick={() => dispatch({ type: 'SET_LOCALE', locale: locale === 'en-GB' ? 'zh-Hans' : 'en-GB' })}
              disabled={!isWriter}
              aria-label={t('locale.label')}
              data-testid="locale-toggle"
            >
              {locale === 'en-GB' ? '中文' : 'English'}
            </button>
            <button
              type="button"
              className="help-button"
              onClick={() => setHelpOpen(true)}
              aria-label={t('nav.help')}
              title={t('nav.help')}
              data-testid="help-button"
            >
              ?
            </button>
          </div>
        </header>

        <main id="main-content" className="app-main" tabIndex={-1}>
          {view === 'library' && (
            <LibraryView
              locale={locale}
              state={state}
              assetDataUrls={assetDataUrls}
              onNewCard={() => handleEditCard(null)}
              onEditCard={(cardId) => handleEditCard(cardId)}
              onRequestDeleteCard={handleRequestDeleteCard}
              onShowCard={handleShowCard}
              onToggleFavourite={handleToggleFavourite}
              onLoadDemo={() => setConfirm({ kind: 'loadDemo' })}
              isWriter={isWriter}
            />
          )}

          {view === 'routines' && (
            <RoutinesView
              locale={locale}
              state={state}
              selectedRoutineId={selectedRoutineId}
              onSelectRoutine={setSelectedRoutineId}
              onCreateRoutine={(title, firstCardId) => {
                dispatch({ type: 'ADD_ROUTINE', title, cardId: firstCardId });
                showToast(t('toast.routineCreated'), 'success');
              }}
              onRenameRoutine={(routineId, title) => dispatch({ type: 'RENAME_ROUTINE', routineId, title })}
              onRequestDeleteRoutine={(routineId) => setConfirm({ kind: 'deleteRoutine', routineId })}
              onPresentRoutine={(routineId) => {
                dispatch({ type: 'PRESENT_ROUTINE', routineId });
                scrollToTop();
              }}
              onAddStep={(routineId, cardId) => dispatch({ type: 'ADD_CARD_TO_ROUTINE', routineId, cardId })}
              onRemoveStep={(routineId, cardId) => dispatch({ type: 'REMOVE_CARD_FROM_ROUTINE', routineId, cardId })}
              onMoveStep={(routineId, cardId, direction) =>
                dispatch({ type: 'MOVE_CARD_IN_ROUTINE', routineId, cardId, direction })
              }
              onShowCard={handleShowCard}
              onExportRoutine={(routineId) => void handleExportRoutine(routineId)}
              onPrintRoutine={handlePrintRoutine}
              onLoadDemo={() => setConfirm({ kind: 'loadDemo' })}
              onCreateCustomCard={handleCreateCustomCard}
              suggestedFirstCardId={suggestedFirstCardId}
              exportProgress={exportProgress}
              isWriter={isWriter}
            />
          )}

          {view === 'stage' && (
            <StageTab
              locale={locale}
              state={state}
              liveFrame={liveFrame}
              frameIssues={frameIssues}
              fitStatus={fitStatus}
              snapshotOutdated={snapshotOutdated}
              projectorStatus={projectorStatus}
              exporting={exportingDisplay}
              restoredPaused={restoredPaused}
              routine={stageRoutine}
              routineIndex={stageRoutineIndex}
              isWriter={isWriter}
              onLanguage={(language) => dispatch({ type: 'SET_DISPLAY_LANGUAGE', language })}
              onBlank={() => dispatch({ type: 'SHOW_BLANK' })}
              onClear={() => dispatch({ type: 'CLEAR_DISPLAY' })}
              onApply={() => dispatch({ type: 'APPLY_DISPLAY_CHANGE' })}
              onExport={() => void handleExportPng()}
              onPrint={handlePrintDisplay}
              onOpenProjector={handleOpenProjector}
              onCloseProjector={projector.closeProjector}
              onShowCard={handleShowCard}
              onPrev={() => navigateStage(-1)}
              onNext={() => navigateStage(1)}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              locale={locale}
              state={state}
              saveError={saveError}
              saveStatus={saveStatus}
              onRetrySave={() => void handleRetrySave()}
              onExportBackupNow={() => void handleExportBackup()}
              onExportBackup={() => void handleExportBackup()}
              backupBusy={backupBusy}
              onImportFile={(file) => void handleImportFile(file)}
              importing={Boolean(importState?.loading)}
              onRequestDemo={() => setConfirm({ kind: 'loadDemo' })}
              onRequestClear={() => setConfirm({ kind: 'clearData' })}
              onSetLocale={(nextLocale) => dispatch({ type: 'SET_LOCALE', locale: nextLocale })}
              onSetLanguage={(language) => dispatch({ type: 'SET_DISPLAY_LANGUAGE', language })}
              isWriter={isWriter}
            />
          )}
        </main>

        <footer className="app-footer">
          <div className="app-footer__brand">
            <strong>Signal</strong>
            <span>{t('brand.tagline')}</span>
          </div>
          <span className="app-footer__note">{t('settings.aboutBody', { version: APP_VERSION })}</span>
        </footer>
      </div>

      {overlayVisible && (
        <StageOverlay
          locale={locale}
          overlayRef={overlayRef}
          frame={liveFrame}
          frameIssues={frameIssues}
          fitWarning={fitStatus && !fitStatus.ok ? fitStatus.message ?? null : null}
          routine={stageRoutine}
          routineIndex={stageRoutineIndex}
          displayLanguage={state.display.language}
          isWriter={isWriter}
          onPrev={() => navigateStage(-1)}
          onNext={() => navigateStage(1)}
          onBlank={() => dispatch({ type: 'SHOW_BLANK' })}
          onCycleLanguage={cycleLanguage}
          onOpenProjector={handleOpenProjector}
          onFullscreen={handleToggleFullscreen}
          onExit={exitOverlay}
        />
      )}

      {editor && (
        <CardEditor
          locale={locale}
          card={editingCard}
          assets={assetRecords}
          existingShortcut={editingShortcut}
          totalImageBytes={totalAssetBytes(state.assets)}
          isWriter={isWriter}
          onSave={handleCardSave}
          onClose={() => setEditor(null)}
        />
      )}

      {helpOpen && <HelpDialog locale={locale} onClose={() => setHelpOpen(false)} />}

      {confirmDialog}

      {importState && (
        <ImportDialog
          locale={locale}
          fileName={importState.fileName}
          preview={importState.preview}
          error={importState.error}
          busy={importState.busy}
          onCancel={() => setImportState(null)}
          onConfirm={(mode) => void handleConfirmImport(mode)}
        />
      )}

      {conflictOpen && (
        <ConfirmDialog
          locale={locale}
          title={t('error.conflictTitle')}
          body={t('error.conflictBody')}
          extra={saveError ?? undefined}
          confirmLabel={t('error.conflictTakeover')}
          cancelLabel={t('error.conflictReload')}
          onConfirm={handleConflictTakeover}
          onCancel={handleConflictReload}
        />
      )}

      {printJob && <PrintSheet locale={locale} frames={printJob.frames} title={printJob.title} />}

      <div className="toast-region" aria-live="polite" aria-atomic="false" data-testid="toast-region">
        {toast && <Toast toast={toast} locale={locale} onDismiss={() => setToast(null)} />}
      </div>

      <div className="sr-only" aria-live="polite" data-testid="stage-source-info">
        {stageRoutine ? `${stageRoutine.title} ${stageRoutineIndex + 1}/${stageRoutine.cardIds.length}` : ''}
      </div>
    </>
  );
}


