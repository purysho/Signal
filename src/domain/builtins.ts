import type { AppState, Card, Locale, TextLanguage } from './types';

/**
 * Built-in cards live in the teacher's document (not a hidden constant) so labels
 * and instructions can be edited and exported with the rest of the teacher's data.
 */
export const BUILTIN_CARDS: readonly Card[] = [
  {
    id: 'builtin-listen',
    kind: 'builtin',
    iconId: 'listen',
    title: { en: 'Listen', zh: '认真倾听' },
    instruction: { en: 'Eyes on the speaker. Ears ready.', zh: '眼睛看说话的人，耳朵认真听。' },
    volume: 'silent',
  },
  {
    id: 'builtin-read',
    kind: 'builtin',
    iconId: 'read',
    title: { en: 'Read', zh: '阅读' },
    instruction: { en: 'Read your book quietly.', zh: '安静地读你的书。' },
    volume: 'silent',
  },
  {
    id: 'builtin-speak',
    kind: 'builtin',
    iconId: 'speak',
    title: { en: 'Speak', zh: '说' },
    instruction: { en: 'Use a clear voice when it is your turn.', zh: '轮到你时，用清楚的声音说。' },
    volume: 'conversation',
  },
  {
    id: 'builtin-write',
    kind: 'builtin',
    iconId: 'write',
    title: { en: 'Write', zh: '写' },
    instruction: { en: 'Write your ideas in your book.', zh: '把你的想法写在本子上。' },
    volume: 'silent',
  },
  {
    id: 'builtin-pair-work',
    kind: 'builtin',
    iconId: 'pair-work',
    title: { en: 'Pair work', zh: '同伴活动' },
    instruction: { en: 'Ask your partner three questions', zh: '问你的同伴三个问题。' },
    volume: 'conversation',
  },
  {
    id: 'builtin-group-work',
    kind: 'builtin',
    iconId: 'group-work',
    title: { en: 'Group work', zh: '小组活动' },
    instruction: {
      en: 'Share your ideas in your group. Everyone gets a turn.',
      zh: '在小组里分享你的想法，每个人都要发言。',
    },
    volume: 'conversation',
  },
  {
    id: 'builtin-quiet',
    kind: 'builtin',
    iconId: 'quiet',
    title: { en: 'Quiet', zh: '安静' },
    instruction: { en: 'Voices off. Eyes on your own work.', zh: '不出声，眼睛看自己的任务。' },
    volume: 'silent',
  },
  {
    id: 'builtin-stop',
    kind: 'builtin',
    iconId: 'stop',
    title: { en: 'Stop', zh: '停' },
    instruction: { en: 'Stop what you are doing. Look and listen.', zh: '停下正在做的事，看老师并认真听。' },
    volume: 'silent',
  },
  {
    id: 'builtin-think',
    kind: 'builtin',
    iconId: 'think',
    title: { en: 'Think', zh: '思考' },
    instruction: { en: 'Think quietly before you share.', zh: '先安静思考，再分享。' },
    volume: 'silent',
  },
  {
    id: 'builtin-hands-up',
    kind: 'builtin',
    iconId: 'hands-up',
    title: { en: 'Hands up', zh: '举手' },
    instruction: { en: 'Raise your hand and wait to be chosen.', zh: '举手，等待老师点名。' },
    volume: 'silent',
  },
  {
    id: 'builtin-tidy-up',
    kind: 'builtin',
    iconId: 'tidy-up',
    title: { en: 'Tidy up', zh: '整理' },
    instruction: { en: 'Put everything back where it belongs.', zh: '把所有东西放回原处。' },
    volume: 'whisper',
  },
  {
    id: 'builtin-line-up',
    kind: 'builtin',
    iconId: 'line-up',
    title: { en: 'Line up', zh: '排队' },
    instruction: { en: 'Stand calmly and wait for your turn.', zh: '安静站好，按顺序等待。' },
    volume: 'silent',
  },
];

export function cloneBuiltinCards(): Card[] {
  return BUILTIN_CARDS.map((card) => ({
    ...card,
    title: { ...card.title },
    instruction: { ...card.instruction },
  }));
}

export function createInitialState(): AppState {
  return {
    schemaVersion: 1,
    revision: 0,
    cards: cloneBuiltinCards(),
    routines: [],
    shortcuts: [],
    favourites: ['builtin-pair-work', 'builtin-listen', 'builtin-quiet'],
    assets: [],
    settings: { locale: 'en-GB' },
    display: { cardSnapshot: null, language: 'en', revision: 0, blank: false },
    stage: { active: false, source: null },
  };
}

export function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${random}`;
}

/** A one-click, deterministic original demo document for trying Signal. */
export function createDemoState(locale: Locale = 'en-GB'): AppState {
  const base = createInitialState();
  return {
    ...base,
    settings: { locale },
    favourites: ['builtin-pair-work', 'builtin-listen', 'builtin-quiet', 'builtin-think'],
    shortcuts: [
      { key: '1', cardId: 'builtin-listen' },
      { key: '2', cardId: 'builtin-pair-work' },
      { key: '3', cardId: 'builtin-quiet' },
      { key: '4', cardId: 'builtin-think' },
    ],
    routines: [
      {
        id: 'demo-routine-think-pair-share',
        title: locale === 'zh-Hans' ? '思考 · 同伴 · 分享' : 'Think · Pair · Share',
        cardIds: ['builtin-think', 'builtin-pair-work', 'builtin-group-work'],
      },
      {
        id: 'demo-routine-tidy-and-line',
        title: locale === 'zh-Hans' ? '整理并排队' : 'Tidy up and line up',
        cardIds: ['builtin-tidy-up', 'builtin-line-up'],
      },
    ],
    display: { cardSnapshot: null, language: 'both', revision: 0, blank: false },
    stage: { active: false, source: null },
  };
}

export const TEXT_LANGUAGE_LABELS: Record<TextLanguage, { en: string; zh: string }> = {
  en: { en: 'English', zh: 'English' },
  zh: { en: '中文', zh: '中文' },
};

export function hasText(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export interface LocalizedBlock {
  lang: TextLanguage;
  text: string;
  fallback: boolean;
}

/**
 * Selects teacher-authored text for the requested display language. It never
 * translates or invents copy: if a translation is missing, the other authored
 * language is shown and marked as a fallback so the UI can label it.
 */
export function localizedBlocks(text: { en: string; zh: string }, language: 'en' | 'zh' | 'both'): LocalizedBlock[] {
  const en = hasText(text.en) ? text.en.trim() : '';
  const zh = hasText(text.zh) ? text.zh.trim() : '';
  if (language === 'both') {
    const blocks: LocalizedBlock[] = [];
    if (en) blocks.push({ lang: 'en', text: en, fallback: false });
    if (zh) blocks.push({ lang: 'zh', text: zh, fallback: false });
    return blocks;
  }
  const primary = language === 'en' ? en : zh;
  if (primary) return [{ lang: language, text: primary, fallback: false }];
  const otherLang: TextLanguage = language === 'en' ? 'zh' : 'en';
  const other = language === 'en' ? zh : en;
  return other ? [{ lang: otherLang, text: other, fallback: true }] : [];
}
