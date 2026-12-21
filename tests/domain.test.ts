import { Blob as NodeBlob } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cloneBuiltinCards, createDemoState, createInitialState, localizedBlocks } from '../src/domain/builtins';
import { signalReducer } from '../src/domain/reducer';
import { DESKTOP_ARTIFACTS, DESKTOP_RELEASE_PUBLISHED, RELEASE_TAG, artifactDownloadUrl } from '../src/domain/release';
import {
  APP_VERSION,
  MAX_CARDS,
  MAX_ROUTINE_CARDS,
  SCHEMA_VERSION,
  type AppState,
  type Card,
  type SignalAction,
} from '../src/domain/types';
import { assertValidPublicFrame, projectDisplayFrame, validateAppState } from '../src/domain/validator';
import { EXPORT_CANVAS, TextOverflowError, fitTextBlock, layoutExportText, totalLayoutHeight, type MeasureText } from '../src/lib/layout';
import {
  clearDocument,
  commitDocument,
  loadDocument,
  openSignalDb,
  replaceDocument,
  RevisionConflictError,
  SignalValidationError,
  type AssetRecord,
} from '../src/lib/storage';
import {
  buildBackup,
  EXPORT_FORMAT,
  mergeImportedState,
  parseImportText,
  replaceWithImportedState,
} from '../src/lib/transfer';

const ROOT = resolve(__dirname, '..');

function apply(state: AppState, ...actions: SignalAction[]): AppState {
  return actions.reduce((current, action) => signalReducer(current, action), state);
}

function withCards(extra: Card[]): AppState {
  const base = createInitialState();
  return { ...base, cards: [...base.cards, ...extra] };
}

function customCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id,
    kind: 'custom',
    iconId: 'star',
    title: { en: `Title ${id}`, zh: `标题 ${id}` },
    instruction: { en: `Instruction ${id}`, zh: `说明 ${id}` },
    ...overrides,
  };
}

const measure: MeasureText = (text, font) => {
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 16);
  let units = 0;
  for (const char of text) units += /[\u2e80-\u9fff\uff00-\uffef]/.test(char) ? 1 : 0.55;
  return units * size;
};

describe('built-in content and localisation', () => {
  it('ships twelve original built-in cards with bilingual copy and volume expectations', () => {
    const state = createInitialState();
    expect(state.cards).toHaveLength(12);
    expect(new Set(state.cards.map((card) => card.id)).size).toBe(12);
    for (const card of state.cards) {
      expect(card.title.en.trim()).not.toBe('');
      expect(card.title.zh.trim()).not.toBe('');
      expect(card.instruction.en.trim()).not.toBe('');
      expect(card.instruction.zh.trim()).not.toBe('');
      expect(card.volume).toBeTruthy();
    }
    expect(validateAppState(state)).toEqual([]);
    expect(state.routines).toEqual([]);
    expect(state.stage).toEqual({ active: false, source: null });
  });

  it('uses the authored language and labels a fallback instead of auto-translating', () => {
    const text = { en: 'Hands up', zh: '' };
    expect(localizedBlocks(text, 'en')).toEqual([{ lang: 'en', text: 'Hands up', fallback: false }]);
    expect(localizedBlocks(text, 'zh')).toEqual([{ lang: 'en', text: 'Hands up', fallback: true }]);
    expect(localizedBlocks(text, 'both')).toEqual([{ lang: 'en', text: 'Hands up', fallback: false }]);
    expect(localizedBlocks({ en: '  ', zh: '  ' }, 'both')).toEqual([]);
  });

  it('clones built-ins so edits never mutate the shipped defaults', () => {
    const first = cloneBuiltinCards();
    first[0].title.en = 'Changed';
    expect(cloneBuiltinCards()[0].title.en).toBe('Listen');
  });
});

describe('display snapshot and stage rules', () => {
  it('keeps a shown card immutable while the live card is edited, until explicitly applied', () => {
    let state = apply(createInitialState(), { type: 'SHOW_CARD', cardId: 'builtin-pair-work' });
    const shown = state.display.cardSnapshot;
    expect(shown?.title.en).toBe('Pair work');
    expect(state.stage).toEqual({ active: true, source: { type: 'card', cardId: 'builtin-pair-work' } });

    state = apply(state, {
      type: 'UPDATE_CARD',
      cardId: 'builtin-pair-work',
      patch: { title: { en: 'Talk to your partner', zh: '和同伴交流' }, volume: null },
    });
    expect(state.cards.find((card) => card.id === 'builtin-pair-work')?.title.en).toBe('Talk to your partner');
    expect(state.display.cardSnapshot?.title.en).toBe('Pair work');
    expect(state.display.cardSnapshot?.volume).toBe('conversation');

    const beforeRevision = state.display.revision;
    state = apply(state, { type: 'APPLY_DISPLAY_CHANGE' });
    expect(state.display.cardSnapshot?.title.en).toBe('Talk to your partner');
    expect(state.display.cardSnapshot?.volume).toBeUndefined();
    expect(state.display.revision).toBe(beforeRevision + 1);
    expect(validateAppState(state)).toEqual([]);
  });

  it('handles blank, clear and stage exit without losing the frozen snapshot on blank', () => {
    let state = apply(createInitialState(), { type: 'SHOW_CARD', cardId: 'builtin-read' });
    state = apply(state, { type: 'SHOW_BLANK' });
    expect(state.display.blank).toBe(true);
    expect(state.display.cardSnapshot?.id).toBe('builtin-read');
    expect(state.stage.active).toBe(true);

    // Changing the display language while blank remains blank.
    state = apply(state, { type: 'SET_DISPLAY_LANGUAGE', language: 'both' });
    expect(state.display.blank).toBe(true);
    expect(state.display.language).toBe('both');

    state = apply(state, { type: 'CLEAR_DISPLAY' });
    expect(state.display).toMatchObject({ blank: false, cardSnapshot: null });
    expect(state.stage).toEqual({ active: false, source: null });
    expect(validateAppState(state)).toEqual([]);

    state = apply(state, { type: 'SHOW_CARD', cardId: 'builtin-quiet' }, { type: 'STAGE_EXIT' });
    expect(state.stage).toEqual({ active: false, source: null });
    expect(state.display.cardSnapshot?.id).toBe('builtin-quiet');
    expect(validateAppState(state)).toEqual([]);
  });

  it('presents routines with clamped navigation and no timer-driven behaviour', () => {
    let state = apply(createInitialState(), { type: 'PRESENT_ROUTINE', routineId: 'demo-routine-think-pair-share' });
    // The initial document has no demo routines, so presenting is a no-op.
    expect(state).toEqual(createInitialState());

    state = createDemoState();
    state = apply(state, { type: 'PRESENT_ROUTINE', routineId: 'demo-routine-think-pair-share' });
    expect(state.stage).toEqual({ active: true, source: { type: 'routine', routineId: 'demo-routine-think-pair-share', index: 0 } });
    expect(state.display.cardSnapshot?.id).toBe('builtin-think');

    state = apply(state, { type: 'STAGE_PREV' });
    expect((state.stage.source as { index: number }).index).toBe(0);

    state = apply(state, { type: 'STAGE_NEXT' });
    expect(state.display.cardSnapshot?.id).toBe('builtin-pair-work');
    state = apply(state, { type: 'STAGE_JUMP', index: 99 });
    expect((state.stage.source as { index: number }).index).toBe(1);

    state = apply(state, { type: 'STAGE_JUMP', index: 2 }, { type: 'STAGE_NEXT' });
    expect((state.stage.source as { index: number }).index).toBe(2);
    state = apply(state, { type: 'SHOW_BLANK' }, { type: 'STAGE_NEXT' });
    // Already at the final card: next is a no-op and the blank screen is preserved.
    expect(state.display.blank).toBe(true);
    expect(state.stage.source).toEqual({ type: 'routine', routineId: 'demo-routine-think-pair-share', index: 2 });
    state = apply(state, { type: 'STAGE_PREV' });
    expect(state.display.blank).toBe(false);
    expect(state.display.cardSnapshot?.id).toBe('builtin-pair-work');
    expect(state.stage.source).toEqual({ type: 'routine', routineId: 'demo-routine-think-pair-share', index: 1 });
    expect(validateAppState(state)).toEqual([]);
  });
});

describe('cards, routines and shortcuts', () => {
  it('enforces the 30-card routine limit and rejects duplicates', () => {
    const extras = Array.from({ length: 30 }, (_, index) => customCard(`c${index}`));
    let state = withCards(extras);
    expect(state.cards).toHaveLength(42);
    state = apply(state, { type: 'ADD_ROUTINE', title: '  Long routine  ', cardId: 'c0', routineId: 'r1' });
    expect(state.routines[0]).toEqual({ id: 'r1', title: 'Long routine', cardIds: ['c0'] });

    state = apply(state, { type: 'ADD_CARD_TO_ROUTINE', routineId: 'r1', cardId: 'c0' });
    expect(state.routines[0].cardIds).toHaveLength(1);

    for (let index = 1; index <= 29; index += 1) {
      state = apply(state, { type: 'ADD_CARD_TO_ROUTINE', routineId: 'r1', cardId: `c${index}` });
    }
    expect(state.routines[0].cardIds).toHaveLength(MAX_ROUTINE_CARDS);
    state = apply(state, { type: 'ADD_CARD_TO_ROUTINE', routineId: 'r1', cardId: 'builtin-listen' });
    expect(state.routines[0].cardIds).toHaveLength(MAX_ROUTINE_CARDS);
    expect(state.routines[0].cardIds).not.toContain('builtin-listen');

    state = apply(state, { type: 'REMOVE_CARD_FROM_ROUTINE', routineId: 'r1', cardId: 'c1' });
    expect(state.routines[0].cardIds).toHaveLength(29);
    state = apply(state, { type: 'MOVE_CARD_IN_ROUTINE', routineId: 'r1', cardId: 'c0', direction: 1 });
    expect(state.routines[0].cardIds.slice(0, 2)).toEqual(['c2', 'c0']);
    expect(validateAppState(state)).toEqual([]);
  });

  it('moves only the shortcuts affected by an assignment', () => {
    let state = createInitialState();
    state = apply(state, { type: 'ASSIGN_SHORTCUT', key: '1', cardId: 'builtin-listen' });
    state = apply(state, { type: 'ASSIGN_SHORTCUT', key: '2', cardId: 'builtin-read' });
    // Reusing key 1 for Read removes Read's old key 2 and Listen's key 1.
    state = apply(state, { type: 'ASSIGN_SHORTCUT', key: '1', cardId: 'builtin-read' });
    expect(state.shortcuts).toEqual([{ key: '1', cardId: 'builtin-read' }]);
    state = apply(state, { type: 'ASSIGN_SHORTCUT', key: '1', cardId: null });
    expect(state.shortcuts).toEqual([]);
    expect(validateAppState(state)).toEqual([]);
  });

  it('refuses to delete a referenced card unless removal from routines is explicit', () => {
    let state = createDemoState();
    state = apply(state, { type: 'PRESENT_ROUTINE', routineId: 'demo-routine-think-pair-share' }, { type: 'STAGE_NEXT' });
    expect(state.display.cardSnapshot?.id).toBe('builtin-pair-work');

    const refused = signalReducer(state, { type: 'DELETE_CARD', cardId: 'builtin-pair-work' });
    expect(refused).toBe(state);

    state = apply(state, { type: 'DELETE_CARD', cardId: 'builtin-pair-work', removeFromRoutines: true });
    expect(state.cards.some((card) => card.id === 'builtin-pair-work')).toBe(false);
    expect(state.routines.find((routine) => routine.id === 'demo-routine-think-pair-share')?.cardIds).toEqual([
      'builtin-think',
      'builtin-group-work',
    ]);
    expect(state.stage.source).toEqual({ type: 'routine', routineId: 'demo-routine-think-pair-share', index: 1 });
    expect(state.display.cardSnapshot?.id).toBe('builtin-group-work');
    expect(state.shortcuts.some((shortcut) => shortcut.cardId === 'builtin-pair-work')).toBe(false);
    expect(state.favourites).not.toContain('builtin-pair-work');
    expect(validateAppState(state)).toEqual([]);
  });

  it('stops at the card limit and caps text lengths', () => {
    const extras = Array.from({ length: MAX_CARDS - 12 }, (_, index) => customCard(`limit-${index}`));
    let state = withCards(extras);
    state = apply(state, { type: 'ADD_CARD', card: customCard('one-too-many') });
    expect(state.cards).toHaveLength(MAX_CARDS);

    state = apply(state, {
      type: 'UPDATE_CARD',
      cardId: 'limit-0',
      patch: { title: { en: 'x'.repeat(150), zh: '标'.repeat(150) } },
    });
    const card = state.cards.find((item) => item.id === 'limit-0');
    expect(card?.title.en).toHaveLength(100);
    expect(card?.title.zh).toHaveLength(100);
    expect(validateAppState(state)).toEqual([]);
  });

  it('toggles favourites idempotently and rejects unknown cards', () => {
    let state = createInitialState();
    state = apply(state, { type: 'TOGGLE_FAVOURITE', cardId: 'builtin-read' });
    expect(state.favourites).toContain('builtin-read');
    state = apply(state, { type: 'TOGGLE_FAVOURITE', cardId: 'builtin-read' });
    expect(state.favourites).not.toContain('builtin-read');
    const unchanged = signalReducer(state, { type: 'TOGGLE_FAVOURITE', cardId: 'missing' });
    expect(unchanged).toBe(state);
  });
});

describe('independent validator and export projection', () => {
  it('reports broken references, duplicate keys and inactive stage sources', () => {
    const state = createDemoState();
    const broken: AppState = {
      ...state,
      routines: [{ id: 'bad-routine', title: 'Bad', cardIds: ['builtin-listen', 'does-not-exist'] }],
      shortcuts: [
        { key: '1', cardId: 'builtin-listen' },
        { key: '1', cardId: 'builtin-read' },
      ],
      favourites: ['ghost', 'builtin-listen', 'builtin-listen'],
      stage: { active: false, source: { type: 'card', cardId: 'builtin-listen' } },
    };
    const codes = validateAppState(broken).map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'routine_card_ref',
        'shortcut_duplicate_key',
        'favourite_card_ref',
        'favourite_duplicate',
        'stage_inactive_source',
      ]),
    );
    expect(validateAppState({ ...state, schemaVersion: 2 }).some((issue) => issue.code === 'schema_version')).toBe(true);
    expect(validateAppState({ ...state, cards: 'nope' }).some((issue) => issue.code === 'cards_shape')).toBe(true);
  });

  it('projects only minimal public frame fields and never leaks IDs or unknown properties', () => {
    const base = createDemoState();
    const state = apply(base, { type: 'SHOW_CARD', cardId: 'builtin-pair-work' });
    const snapshot = state.display.cardSnapshot as Card & { secret?: string };
    snapshot.secret = 'teacher-only-note';
    const { frame, issues } = projectDisplayFrame({ ...state.display, cardSnapshot: snapshot }, new Map());
    expect(issues).toEqual([]);
    expect(frame).not.toBeNull();
    expect(frame?.card).toEqual({
      title: { en: 'Pair work', zh: '同伴活动' },
      instruction: { en: 'Ask your partner three questions', zh: '问你的同伴三个问题。' },
      iconId: 'pair-work',
      volume: 'conversation',
    });
    expect(JSON.stringify(frame)).not.toContain('builtin-pair-work');
    expect(JSON.stringify(frame)).not.toContain('teacher-only-note');
    expect(assertValidPublicFrame(frame)).toBe(true);
    expect(assertValidPublicFrame({ ...frame, card: { ...(frame?.card as object), extra: true } })).toBe(false);
  });

  it('returns a blank frame for a blank display and flags missing custom images', () => {
    const base = createDemoState();
    const blank = apply(base, { type: 'SHOW_CARD', cardId: 'builtin-read' }, { type: 'SHOW_BLANK' });
    expect(projectDisplayFrame(blank.display, new Map()).frame).toEqual({ blank: true, language: 'both', card: null });

    const withImage: AppState = {
      ...base,
      assets: [{ id: 'a1', name: 'chart.png', mime: 'image/png', size: 100, width: 10, height: 10 }],
      cards: [...base.cards, customCard('with-image', { assetId: 'a1' })],
    };
    const shown = apply(withImage, { type: 'SHOW_CARD', cardId: 'with-image' });
    const missing = projectDisplayFrame(shown.display, new Map());
    expect(missing.issues.map((issue) => issue.code)).toContain('missing_image');
    // The projection degrades to an icon panel; callers must treat any issue as blocking.
    expect(missing.frame?.card?.imageDataUrl).toBeUndefined();

    const good = projectDisplayFrame(shown.display, new Map([['a1', 'data:image/png;base64,AAAA']]));
    expect(good.issues).toEqual([]);
    expect(good.frame?.card?.imageDataUrl).toBe('data:image/png;base64,AAAA');
  });
});

describe('1920×1080 export text layout', () => {
  it('fits ordinary bilingual text', () => {
    const layout = layoutExportText(
      {
        title: { en: 'Pair work', zh: '同伴活动' },
        instruction: { en: 'Ask your partner three questions', zh: '问你的同伴三个问题。' },
        language: 'both',
      },
      measure,
    );
    expect(EXPORT_CANVAS).toEqual({ width: 1920, height: 1080, margin: 96 });
    expect(layout.blocks).toHaveLength(2);
    expect(layout.showLabels).toBe(true);
    expect(totalLayoutHeight(layout, 'both')).toBeLessThanOrEqual(790);
    expect(layout.blocks.map((block) => block.label)).toEqual(['ENGLISH', '中文']);
  });

  it('marks a fallback language in single-language mode', () => {
    const layout = layoutExportText(
      { title: { en: 'Only English', zh: '' }, instruction: { en: 'Read this', zh: '' }, language: 'zh' },
      measure,
    );
    expect(layout.blocks).toHaveLength(1);
    expect(layout.blocks[0].fallback).toBe(true);
    expect(layout.showLabels).toBe(true);
    expect(layout.blocks[0].label).toBe('ENGLISH');
  });

  it('blocks export when even the smallest permitted text cannot fit', () => {
    expect(() =>
      layoutExportText(
        {
          title: { en: 'A very long title '.repeat(40), zh: '很长的标题'.repeat(40) },
          instruction: { en: 'Long instruction '.repeat(160), zh: '很长的说明'.repeat(160) },
          language: 'both',
        },
        measure,
      ),
    ).toThrow(TextOverflowError);

    const fitted = fitTextBlock('one two three four', { maxWidth: 100, maxLines: 2, startSize: 30, minSize: 10, family: 'sans', measure });
    expect(fitted).not.toBeNull();
    expect(fitted!.lines.length).toBeLessThanOrEqual(2);
    expect(fitted!.lines.join(' ').replace(/\s+/g, ' ')).toBe('one two three four');
  });
});

describe('storage compare-and-set and image cleanup', () => {
  let db: IDBDatabase;

  beforeAll(async () => {
    db = await openSignalDb();
  });

  afterAll(() => db.close());

  beforeEach(async () => {
    await clearDocument(db);
  });

  it('commits sequential revisions and rejects a stale base revision with a conflict', async () => {
    const initial = createInitialState();
    const first = await commitDocument(db, initial, 0);
    expect(first.revision).toBe(1);
    const second = await commitDocument(db, { ...first, revision: first.revision }, 1);
    expect(second.revision).toBe(2);

    await expect(commitDocument(db, { ...second, revision: 99 }, 1)).rejects.toBeInstanceOf(RevisionConflictError);
    const loaded = await loadDocument(db);
    expect(loaded.state?.revision).toBe(2);

    const takeover = await commitDocument(db, { ...second, revision: 3 }, 1, { takeover: true });
    expect(takeover.revision).toBe(3);
    const after = await loadDocument(db);
    expect(after.state?.revision).toBe(3);
  });

  it('rejects invalid documents before writing', async () => {
    const invalid = { ...createInitialState(), schemaVersion: 99 } as unknown as AppState;
    await expect(commitDocument(db, invalid, 0)).rejects.toBeInstanceOf(SignalValidationError);
    expect((await loadDocument(db)).state).toBeNull();
  });

  it('garbage-collects image blobs no longer referenced by cards or the display snapshot', async () => {
    // Node's Blob is structured-cloneable by fake-indexeddb; jsdom's Blob is not.
    const blob = new NodeBlob([new Uint8Array([1, 2, 3])], { type: 'image/png' }) as unknown as Blob;
    const record: AssetRecord = { id: 'asset-1', name: 'one.png', mime: 'image/png', size: 3, width: 4, height: 4, blob };
    const base = createInitialState();
    const withAsset: AppState = {
      ...base,
      assets: [{ id: 'asset-1', name: 'one.png', mime: 'image/png', size: 3, width: 4, height: 4 }],
      cards: [...base.cards, customCard('image-card', { assetId: 'asset-1' })],
    };
    const first = await commitDocument(db, withAsset, 0, { assets: [record] });
    expect((await loadDocument(db)).assets.map((asset) => asset.id)).toEqual(['asset-1']);

    const withoutCardAsset: AppState = {
      ...first,
      cards: first.cards.map((card) => (card.id === 'image-card' ? { ...card, assetId: undefined } : card)),
    };
    await commitDocument(db, withoutCardAsset, first.revision);
    const loaded = await loadDocument(db);
    expect(loaded.assets).toEqual([]);

    const replaced = await replaceDocument(db, { ...createInitialState(), revision: 50 }, []);
    expect(replaced.revision).toBe(50);
  });
});

describe('backup, import validation and merge policy', () => {
  it('round-trips a valid backup and keeps the export envelope', async () => {
    const state = createDemoState();
    const backup = await buildBackup(state, []);
    expect(backup.filename).toMatch(/^signal-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = JSON.parse(backup.json);
    expect(parsed).toMatchObject({ format: EXPORT_FORMAT, version: 1, appVersion: APP_VERSION });
    const preview = await parseImportText(backup.json);
    expect(preview.counts).toEqual({ cards: 12, routines: 2, shortcuts: 4, assets: 0 });
    expect(preview.warnings).toEqual([]);
    expect(preview.document.stage).toEqual({ active: false, source: null });
    expect(validateAppState(preview.document)).toEqual([]);
  });

  it('rejects malformed, empty and foreign files with stable error codes', async () => {
    await expect(parseImportText('')).rejects.toMatchObject({ name: 'ImportError', code: 'empty' });
    await expect(parseImportText('{ not json')).rejects.toMatchObject({ code: 'malformed_json' });
    await expect(parseImportText('[]')).rejects.toMatchObject({ code: 'envelope' });
    await expect(parseImportText(JSON.stringify({ format: 'other', version: 1 }))).rejects.toMatchObject({ code: 'format' });
    await expect(parseImportText(JSON.stringify({ format: EXPORT_FORMAT, version: 9, document: {}, assets: [] }))).rejects.toMatchObject({ code: 'version' });
    const badDoc = { format: EXPORT_FORMAT, version: 1, document: { ...createInitialState(), revision: -1 }, assets: [] };
    await expect(parseImportText(JSON.stringify(badDoc))).rejects.toMatchObject({ code: 'invalid_document' });
  });

  it('reports partial-language cards as import warnings without inventing translations', async () => {
    const base = createInitialState();
    const partial: AppState = {
      ...base,
      revision: 3,
      cards: [...base.cards, customCard('partial', { title: { en: '', zh: '只有中文' }, instruction: { en: 'English only', zh: '' } })],
    };
    const backup = await buildBackup(partial, []);
    const preview = await parseImportText(backup.json);
    expect(preview.warnings).toEqual([
      { cardId: 'partial', title: '只有中文', missing: ['titleEn', 'instructionZh'] },
    ]);
    expect(preview.document.cards.find((card) => card.id === 'partial')?.title).toEqual({ en: '', zh: '只有中文' });
  });

  it('merges with fresh IDs, remaps references, keeps local shortcut keys and validates the result', async () => {
    const current = apply(createInitialState(), { type: 'ASSIGN_SHORTCUT', key: '1', cardId: 'builtin-listen' });
    const incoming: AppState = {
      schemaVersion: SCHEMA_VERSION,
      revision: 7,
      cards: [customCard('in-card'), customCard('in-card-2')],
      routines: [{ id: 'in-routine', title: 'Imported routine', cardIds: ['in-card', 'in-card-2'] }],
      shortcuts: [
        { key: '1', cardId: 'in-card' },
        { key: '2', cardId: 'in-card-2' },
      ],
      favourites: ['in-card'],
      assets: [],
      settings: { locale: 'zh-Hans' },
      display: { cardSnapshot: null, language: 'en', revision: 0, blank: false },
      stage: { active: false, source: null },
    };
    const merged = mergeImportedState(current, incoming, []);
    expect(merged.state.cards).toHaveLength(14);
    const importedCards = merged.state.cards.slice(12);
    expect(importedCards.every((card) => card.id !== 'in-card' && card.id !== 'in-card-2')).toBe(true);
    const importedRoutine = merged.state.routines[0];
    expect(importedRoutine.id).not.toBe('in-routine');
    expect(importedRoutine.cardIds).toEqual(importedCards.map((card) => card.id));
    // Local key 1 is preserved; incoming key 2 is remapped to the new card ID.
    expect(merged.state.shortcuts).toEqual([
      { key: '1', cardId: 'builtin-listen' },
      { key: '2', cardId: importedCards[1].id },
    ]);
    expect(merged.state.favourites).toContain(importedCards[0].id);
    expect(merged.state.settings.locale).toBe('en-GB');
    expect(merged.state.revision).toBe(current.revision + 1);
    expect(validateAppState(merged.state)).toEqual([]);
  });

  it('replaces local content, resets the stage and keeps the imported display', () => {
    const current = apply(createInitialState(), { type: 'SHOW_CARD', cardId: 'builtin-read' });
    const incoming = createDemoState('zh-Hans');
    incoming.display = {
      cardSnapshot: incoming.cards.find((card) => card.id === 'builtin-pair-work') ?? null,
      language: 'zh',
      revision: 4,
      blank: false,
    };
    incoming.stage = { active: true, source: { type: 'card', cardId: 'builtin-pair-work' } };
    const result = replaceWithImportedState(current, incoming, []);
    expect(result.state.revision).toBe(current.revision + 1);
    expect(result.state.stage).toEqual({ active: false, source: null });
    expect(result.state.display.cardSnapshot?.id).toBe('builtin-pair-work');
    expect(result.state.settings.locale).toBe('zh-Hans');
    expect(result.state.cards).toHaveLength(12);
    expect(validateAppState(result.state)).toEqual([]);
  });
});

describe('desktop artifact contract', () => {
  it('keeps release links pending until a tag has actually published the release', () => {
    expect(RELEASE_TAG).toBe('v1.0.0');
    expect(DESKTOP_RELEASE_PUBLISHED).toBe(false);
    expect(artifactDownloadUrl('SHA256SUMS.txt')).toBe(
      'https://github.com/purysho/Signal/releases/latest/download/SHA256SUMS.txt',
    );
  });

  it('lists exactly the six required desktop artifacts', () => {
    expect(DESKTOP_ARTIFACTS.map((artifact) => artifact.asset)).toEqual([
      'Signal-Windows-x64-Setup.exe',
      'Signal-macOS-arm64.dmg',
      'Signal-macOS-x64.dmg',
      'Signal-Linux-x64.AppImage',
      'Signal-Linux-x64.deb',
      'SHA256SUMS.txt',
    ]);
    expect(new Set(DESKTOP_ARTIFACTS.map((artifact) => artifact.asset)).size).toBe(6);
  });

  it('matches the electron-builder configuration and package version', () => {
    const builder = readFileSync(resolve(ROOT, 'electron-builder.yml'), 'utf8');
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string; main: string };
    expect(pkg.version).toBe(APP_VERSION);
    expect(pkg.main).toBe('electron/main.cjs');
    expect(builder).toContain('Signal-Windows-x64-Setup.${ext}');
    expect(builder).toContain('Signal-macOS-${arch}.${ext}');
    expect(builder).toContain('Signal-Linux-x64.AppImage');
    expect(builder).toContain('Signal-Linux-x64.deb');
    expect(builder).toContain('arm64');
    expect(builder).toContain('x64');
    expect(builder).toContain('nsis');
    expect(builder).toContain('dmg');
    expect(builder).toContain('AppImage');
    expect(builder).toContain('deb');
  });
});
