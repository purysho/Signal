import { localizedBlocks } from '../domain/builtins';
import type { BilingualText, LanguageDisplay } from '../domain/types';

export type MeasureText = (text: string, font: string) => number;

export interface FitOptions {
  maxWidth: number;
  maxLines: number;
  maxHeight?: number;
  startSize: number;
  minSize: number;
  lineHeightRatio?: number;
  weight?: number;
  family: string;
  step?: number;
  /** Canvas-backed text measurement supplied by the renderer. */
  measure: MeasureText;
}

export interface FittedText {
  fontSize: number;
  lineHeight: number;
  lines: string[];
  height: number;
  font: string;
}

export class TextOverflowError extends Error {
  code = 'text_overflow';
  constructor(message: string) {
    super(message);
    this.name = 'TextOverflowError';
  }
}

function isCjkOrFullwidth(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0xff00 && code <= 0xffef)
  );
}

/** Splits text into CJK characters, Latin words and whitespace for line wrapping. */
export function tokenizeForWrap(text: string): string[] {
  const tokens: string[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) {
      tokens.push(buffer);
      buffer = '';
    }
  };
  for (const char of text) {
    if (/\s/.test(char)) {
      flush();
      tokens.push(' ');
    } else if (isCjkOrFullwidth(char)) {
      flush();
      tokens.push(char);
    } else {
      buffer += char;
    }
  }
  flush();
  return tokens;
}

function breakLongToken(token: string, font: string, maxWidth: number, measure: MeasureText): string[] {
  const parts: string[] = [];
  let current = '';
  for (const char of token) {
    const candidate = current + char;
    if (current && measure(candidate, font) > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** Wraps Latin by word and CJK by character, never truncating or dropping content. */
export function wrapText(text: string, font: string, maxWidth: number, measure: MeasureText): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.trim().length === 0) {
      if (paragraphs.length > 1) lines.push('');
      continue;
    }
    const tokens = tokenizeForWrap(paragraph.trim());
    let current = '';
    for (const token of tokens) {
      if (token === ' ') {
        if (current && measure(`${current} `, font) <= maxWidth) current += ' ';
        continue;
      }
      const candidate = current + token;
      if (measure(candidate, font) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current.trimEnd());
        current = '';
      }
      if (measure(token, font) <= maxWidth) {
        current = token;
      } else {
        const pieces = breakLongToken(token, font, maxWidth, measure);
        lines.push(...pieces.slice(0, -1));
        current = pieces[pieces.length - 1] ?? '';
      }
    }
    if (current) lines.push(current.trimEnd());
  }
  return lines;
}

/** Finds the largest font size that keeps every character inside the given box. */
export function fitTextBlock(text: string, options: FitOptions): FittedText | null {
  const { maxWidth, maxLines, maxHeight, startSize, minSize, weight = 700, family, step = 2 } = options;
  const ratio = options.lineHeightRatio ?? 1.12;
  for (let size = startSize; size >= minSize; size -= step) {
    const font = `${weight} ${size}px ${family}`;
    const lines = wrapText(text, font, maxWidth, options.measure);
    const lineHeight = Math.round(size * ratio);
    const height = lines.length * lineHeight;
    if (lines.length <= maxLines && (maxHeight === undefined || height <= maxHeight)) {
      return { fontSize: size, lineHeight, lines, height, font };
    }
  }
  return null;
}

export interface ExportBlockFit {
  lang: 'en' | 'zh';
  fallback: boolean;
  label: string;
  title: FittedText;
  instruction: FittedText;
}

export interface ExportTextLayout {
  blocks: ExportBlockFit[];
  titleSize: number;
  instructionSize: number;
  showLabels: boolean;
}

export interface CardLayoutInput {
  title: BilingualText;
  instruction: BilingualText;
  language: LanguageDisplay;
}

export interface LayoutMetrics {
  contentWidth: number;
  contentHeight: number;
  titleMaxLines: number;
  titleStart: number;
  titleMin: number;
  instructionMaxLines: number;
  instructionStart: number;
  instructionMin: number;
  labelHeight: number;
  labelGap: number;
  titleGap: number;
  blockGap: number;
  family: string;
}

export const EXPORT_CANVAS = { width: 1920, height: 1080, margin: 96 } as const;
export const EXPORT_FONT_FAMILY =
  '"Segoe UI", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", Arial, sans-serif';

export function layoutMetrics(language: LanguageDisplay): LayoutMetrics {
  const both = language === 'both';
  return {
    contentWidth: 1090,
    contentHeight: 790,
    titleMaxLines: both ? 2 : 2,
    titleStart: both ? 76 : 104,
    titleMin: both ? 46 : 58,
    instructionMaxLines: both ? 4 : 5,
    instructionStart: both ? 50 : 66,
    instructionMin: both ? 28 : 34,
    labelHeight: both ? 32 : 28,
    labelGap: both ? 12 : 10,
    titleGap: 18,
    blockGap: 36,
    family: EXPORT_FONT_FAMILY,
  };
}

function expectedBlockHeight(
  fit: ExportBlockFit,
  labelVisible: boolean,
  metrics: LayoutMetrics,
): number {
  return (
    (labelVisible ? metrics.labelHeight + metrics.labelGap : 0) +
    fit.title.height +
    metrics.titleGap +
    fit.instruction.height
  );
}

/**
 * Computes complete text layout for a 1920×1080 Signal card. If the smallest
 * permitted sizes cannot fit, it throws TextOverflowError so export is blocked
 * with an actionable warning rather than clipping teacher content.
 */
export function layoutExportText(input: CardLayoutInput, measure: MeasureText): ExportTextLayout {
  const metrics = layoutMetrics(input.language);
  const titleBlocks = localizedBlocks(input.title, input.language);
  const instructionBlocks = localizedBlocks(input.instruction, input.language);
  if (titleBlocks.length === 0 || instructionBlocks.length === 0) {
    throw new TextOverflowError('This card has no title or instruction in the selected language.');
  }
  const showLabels = input.language === 'both' || titleBlocks.some((block) => block.fallback) || instructionBlocks.some((block) => block.fallback);

  for (let titleSize = metrics.titleStart; titleSize >= metrics.titleMin; titleSize -= 2) {
    for (let instructionSize = metrics.instructionStart; instructionSize >= metrics.instructionMin; instructionSize -= 2) {
      const blocks: ExportBlockFit[] = [];
      let totalHeight = 0;
      let fits = true;
      for (let index = 0; index < titleBlocks.length; index += 1) {
        const titleBlock = titleBlocks[index];
        const instructionBlock = instructionBlocks[index] ?? instructionBlocks[instructionBlocks.length - 1];
        const title = fitTextBlock(titleBlock.text, {
          maxWidth: metrics.contentWidth,
          maxLines: metrics.titleMaxLines,
          startSize: titleSize,
          minSize: titleSize,
          weight: 750,
          lineHeightRatio: 1.08,
          family: metrics.family,
          measure,
        });
        const instruction = fitTextBlock(instructionBlock.text, {
          maxWidth: metrics.contentWidth,
          maxLines: metrics.instructionMaxLines,
          startSize: instructionSize,
          minSize: instructionSize,
          weight: 500,
          lineHeightRatio: 1.25,
          family: metrics.family,
          measure,
        });
        if (!title || !instruction) {
          fits = false;
          break;
        }
        const block: ExportBlockFit = {
          lang: titleBlock.lang,
          fallback: titleBlock.fallback || instructionBlock.fallback,
          label: titleBlock.lang === 'en' ? 'ENGLISH' : '中文',
          title,
          instruction,
        };
        totalHeight += expectedBlockHeight(block, showLabels, metrics) + (index > 0 ? metrics.blockGap : 0);
        if (totalHeight > metrics.contentHeight) {
          fits = false;
          break;
        }
        blocks.push(block);
      }
      if (fits) {
        return { blocks, titleSize, instructionSize, showLabels };
      }
    }
  }
  throw new TextOverflowError(
    'The text is too long to fit a 1920×1080 card even at the smallest readable size. Shorten the title or instruction, then try again.',
  );
}

export function totalLayoutHeight(layout: ExportTextLayout, language: LanguageDisplay): number {
  const metrics = layoutMetrics(language);
  return layout.blocks.reduce(
    (sum, block, index) => sum + expectedBlockHeight(block, layout.showLabels, metrics) + (index > 0 ? metrics.blockGap : 0),
    0,
  );
}
