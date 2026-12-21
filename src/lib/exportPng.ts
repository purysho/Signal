import { iconSvgDocument } from '../domain/iconArt';
import { localizedBlocks } from '../domain/builtins';
import type { AppState, Card, Display, Locale, PublicFrame, Routine } from '../domain/types';
import { projectDisplayFrame, type ValidationIssue } from '../domain/validator';
import { volumeText, translate } from '../locales';
import { blobToDataUrl } from './assets';
import {
  EXPORT_CANVAS,
  EXPORT_FONT_FAMILY,
  TextOverflowError,
  layoutExportText,
  totalLayoutHeight,
  type ExportTextLayout,
  type MeasureText,
} from './layout';
import type { AssetRecord } from './storage';

export const EXPORT_WIDTH = EXPORT_CANVAS.width;
export const EXPORT_HEIGHT = EXPORT_CANVAS.height;

const COLORS = {
  navy: '#173047',
  navySoft: '#28485F',
  teal: '#187D78',
  tealSoft: '#DDEBE8',
  cream: '#F7F5EF',
  amber: '#E9B44C',
  white: '#FFFFFF',
};

export interface RenderedFile {
  filename: string;
  width: number;
  height: number;
}

export class RoutineExportError extends Error {
  cardTitle: string;
  constructor(cardTitle: string, cause: string) {
    super(cause);
    this.name = 'RoutineExportError';
    this.cardTitle = cardTitle;
  }
}

function makeCanvas(width = EXPORT_WIDTH, height = EXPORT_HEIGHT): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function contextFor(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  return ctx;
}

export function measureWithCanvas(canvas: HTMLCanvasElement): MeasureText {
  const ctx = contextFor(canvas);
  return (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
}

export function preflightFrame(frame: PublicFrame): { ok: boolean; message?: string } {
  if (frame.blank || !frame.card) return { ok: true };
  try {
    const canvas = makeCanvas();
    layoutExportText(
      { title: frame.card.title, instruction: frame.card.instruction, language: frame.language },
      measureWithCanvas(canvas),
    );
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Text does not fit.' };
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The card image could not be loaded for rendering.'));
    image.src = src;
  });
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

async function drawIconPanel(
  ctx: CanvasRenderingContext2D,
  frame: PublicFrame,
  card: NonNullable<PublicFrame['card']>,
): Promise<void> {
  const panel = { x: 96, y: 96, w: 520, h: 888 };
  ctx.save();
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 52);
  ctx.fillStyle = COLORS.navy;
  ctx.fill();
  ctx.clip();

  // Soft orbital curves keep the panel recognisably Signal without competing with the icon.
  ctx.strokeStyle = 'rgba(247,245,239,0.06)';
  ctx.lineWidth = 44;
  ctx.beginPath();
  ctx.arc(96, 880, 280, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(650, 160, 210, 0, Math.PI * 2);
  ctx.stroke();

  // Wordmark
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.arc(166, 160, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.cream;
  ctx.font = `750 28px ${EXPORT_FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('S I G N A L', 194, 162);

  // Icon tile
  const tileX = 196;
  const tileY = 236;
  const tileSize = 320;
  ctx.save();
  roundRect(ctx, tileX, tileY, tileSize, tileSize, 72);
  ctx.fillStyle = COLORS.cream;
  ctx.fill();
  ctx.clip();
  if (card.imageDataUrl) {
    try {
      const image = await loadImage(card.imageDataUrl);
      drawContainedImage(ctx, image, tileX + 10, tileY + 10, tileSize - 20, tileSize - 20);
    } catch {
      // Keep the calm cream tile if an image fails to load; the export preflight already validated it.
    }
  } else {
    try {
      const image = await loadImage(iconSvgDocument(card.iconId, COLORS.navy, 512));
      drawContainedImage(ctx, image, tileX + 28, tileY + 28, tileSize - 56, tileSize - 56);
    } catch {
      // Vector icon unavailable: the panel still looks intentional.
    }
  }
  ctx.restore();
  roundRect(ctx, tileX, tileY, tileSize, tileSize, 72);
  ctx.strokeStyle = 'rgba(233,180,76,0.9)';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Volume expectation
  const contentX = 152;
  const y = 752;
  if (card.volume) {
    ctx.fillStyle = 'rgba(247,245,239,0.08)';
    roundRect(ctx, contentX - 24, 716, 392, 170, 30);
    ctx.fill();
    ctx.font = `600 22px ${EXPORT_FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(247,245,239,0.62)';
    ctx.textBaseline = 'top';
    const header = frame.language === 'zh' ? '音量要求' : frame.language === 'both' ? '音量要求 · VOLUME' : 'VOLUME EXPECTATION';
    ctx.fillText(header, contentX, 740);

    // Five ascending bars, with active level accent for quick visual scanning.
    const levels = { silent: 0, whisper: 1, conversation: 2, presentation: 3 } as const;
    const active = levels[card.volume];
    for (let bar = 0; bar < 4; bar += 1) {
      const barHeight = 16 + bar * 9;
      ctx.fillStyle = bar <= active ? COLORS.amber : 'rgba(247,245,239,0.2)';
      roundRect(ctx, contentX + bar * 17, 826 - barHeight, 10, barHeight, 5);
      ctx.fill();
    }
    ctx.font = `700 31px ${EXPORT_FONT_FAMILY}`;
    ctx.fillStyle = COLORS.cream;
    const label = volumeText(card.volume, frame.language);
    const labelX = contentX + 88;
    const maxLabelWidth = 258;
    // Fit the volume label on up to two lines.
    const labelSize = ctx.measureText(label).width > maxLabelWidth && frame.language === 'both' ? 25 : 31;
    ctx.font = `700 ${labelSize}px ${EXPORT_FONT_FAMILY}`;
    const parts = frame.language === 'both' ? label.split(' · ') : [label];
    if (parts.length === 2) {
      ctx.fillText(parts[0], labelX, 806);
      ctx.font = `600 26px ${EXPORT_FONT_FAMILY}`;
      ctx.fillStyle = COLORS.amber;
      ctx.fillText(parts[1], labelX, 842);
    } else {
      ctx.fillText(parts[0], labelX, 816);
    }
  } else {
    ctx.fillStyle = COLORS.cream;
    ctx.font = `600 32px ${EXPORT_FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    ctx.fillText(translate('en-GB', 'brand.tagline'), contentX - 24, 790);
  }
  ctx.restore();
  void y;
}

function drawNeutral(ctx: CanvasRenderingContext2D, frame: PublicFrame, locale: Locale): void {
  ctx.fillStyle = COLORS.navy;
  ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  ctx.save();
  ctx.strokeStyle = 'rgba(247,245,239,0.05)';
  ctx.lineWidth = 72;
  ctx.beginPath();
  ctx.arc(1740, 880, 420, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(80, 100, 280, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Central mark
  ctx.fillStyle = COLORS.teal;
  ctx.beginPath();
  ctx.arc(960, 390, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.cream;
  ctx.beginPath();
  ctx.arc(960, 390, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.amber;
  ctx.beginPath();
  ctx.arc(960, 390, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.cream;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(960, 390, 92, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const isClear = !frame.blank && !frame.card;
  const lines: string[] = [];
  if (frame.language === 'both') {
    lines.push(isClear ? 'The display is clear.' : 'Ready when you are.');
    lines.push(isClear ? '展示已清空。' : '准备好就开始。');
  } else if (frame.language === 'zh') {
    lines.push(isClear ? '展示已清空。' : '准备好就开始。');
  } else {
    lines.push(isClear ? 'The display is clear.' : 'Ready when you are.');
  }
  ctx.fillStyle = COLORS.cream;
  ctx.font = `700 ${lines.length > 1 ? 82 : 94}px ${EXPORT_FONT_FAMILY}`;
  ctx.fillText(lines[0], 960, 590);
  if (lines[1]) {
    ctx.fillStyle = 'rgba(247,245,239,0.74)';
    ctx.font = `500 60px ${EXPORT_FONT_FAMILY}`;
    ctx.fillText(lines[1], 960, 704);
  }
  ctx.fillStyle = 'rgba(247,245,239,0.5)';
  ctx.font = `600 26px ${EXPORT_FONT_FAMILY}`;
  ctx.fillText('S I G N A L', 960, 948);
  void locale;
}

function drawLanguageLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  height: number,
): void {
  ctx.font = `750 19px ${EXPORT_FONT_FAMILY}`;
  const width = ctx.measureText(text).width + 30;
  ctx.fillStyle = COLORS.tealSoft;
  roundRect(ctx, x, y, width, height, height / 2);
  ctx.fill();
  ctx.fillStyle = COLORS.teal;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 15, y + height / 2 + 1);
}

export async function renderFrameToCanvas(frame: PublicFrame, locale: Locale): Promise<HTMLCanvasElement> {
  const canvas = makeCanvas();
  const ctx = contextFor(canvas);
  if (frame.blank || !frame.card) {
    drawNeutral(ctx, frame, locale);
    return canvas;
  }
  const card = frame.card;
  const layout: ExportTextLayout = layoutExportText(
    { title: card.title, instruction: card.instruction, language: frame.language },
    measureWithCanvas(canvas),
  );

  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  // Warm paper accent in the top-right corner
  ctx.save();
  ctx.fillStyle = 'rgba(24,125,120,0.055)';
  ctx.beginPath();
  ctx.arc(1830, 80, 250, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(233,180,76,0.12)';
  ctx.beginPath();
  ctx.arc(1760, 60, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  await drawIconPanel(ctx, frame, card);

  const x = 700;
  const totalHeight = totalLayoutHeight(layout, frame.language);
  const areaTop = 150;
  const areaBottom = 932;
  let y = Math.max(areaTop, areaTop + (areaBottom - areaTop - totalHeight) / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Accent rule
  ctx.fillStyle = COLORS.amber;
  roundRect(ctx, x, y - 32, 112, 10, 5);
  ctx.fill();

  layout.blocks.forEach((block, index) => {
    if (index > 0) y += 36;
    if (layout.showLabels) {
      const label = block.fallback ? `${block.label} · ${block.lang === 'en' ? 'FALLBACK' : '替代'}` : block.label;
      drawLanguageLabel(ctx, label, x, y, 32);
      y += 44;
    }
    ctx.fillStyle = COLORS.navy;
    ctx.font = block.title.font;
    for (const line of block.title.lines) {
      ctx.fillText(line, x, y);
      y += block.title.lineHeight;
    }
    y += 18;
    ctx.fillStyle = COLORS.navySoft;
    ctx.font = block.instruction.font;
    for (const line of block.instruction.lines) {
      ctx.fillText(line, x, y);
      y += block.instruction.lineHeight;
    }
  });

  // Footer
  ctx.fillStyle = COLORS.teal;
  ctx.font = `750 22px ${EXPORT_FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('S I G N A L', 700, 1012);
  ctx.fillStyle = 'rgba(23,48,71,0.52)';
  ctx.font = `500 22px ${EXPORT_FONT_FAMILY}`;
  ctx.fillText(translate(locale, 'brand.tagline'), 858, 1013);

  return canvas;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The browser could not encode the PNG.'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .toLowerCase();
  return slug || fallback;
}

export async function buildAssetDataUrls(assets: AssetRecord[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const asset of assets) map.set(asset.id, await blobToDataUrl(asset.blob));
  return map;
}

export function displayToFrame(display: Display, dataUrls: ReadonlyMap<string, string>): PublicFrame {
  const { frame, issues } = projectDisplayFrame(display, dataUrls);
  if (issues.length > 0 || !frame) {
    throw new TextOverflowError(issues[0]?.message ?? 'The current card cannot be exported.');
  }
  return frame;
}

export async function exportDisplayPng(
  display: Display,
  assetRecords: AssetRecord[],
  locale: Locale,
): Promise<RenderedFile> {
  const dataUrls = await buildAssetDataUrls(assetRecords);
  const frame = displayToFrame(display, dataUrls);
  const preflight = preflightFrame(frame);
  if (!preflight.ok) throw new TextOverflowError(preflight.message ?? 'Text does not fit.');
  const canvas = await renderFrameToCanvas(frame, locale);
  const blob = await canvasToPngBlob(canvas);
  const title = frame.card ? localizedBlocks(frame.card.title, frame.language)[0]?.text : null;
  const filename = frame.blank
    ? 'signal-neutral-screen.png'
    : !frame.card
      ? 'signal-cleared-screen.png'
      : `signal-card-${slugify(title ?? 'card', 'card')}.png`;
  downloadBlob(blob, filename);
  return { filename, width: EXPORT_WIDTH, height: EXPORT_HEIGHT };
}

function frameIssuesFromCard(card: Card, display: Display, dataUrls: ReadonlyMap<string, string>) {
  const { frame, issues } = projectDisplayFrame(
    { ...display, cardSnapshot: card, blank: false, revision: 0 },
    dataUrls,
  );
  return { frame, issues };
}

export async function exportRoutinePngs(
  routine: Routine,
  state: AppState,
  assetRecords: AssetRecord[],
  locale: Locale,
  onProgress?: (current: number, total: number) => void,
): Promise<RenderedFile[]> {
  const dataUrls = await buildAssetDataUrls(assetRecords);
  const cards = routine.cardIds
    .map((id) => state.cards.find((card) => card.id === id))
    .filter((card): card is Card => Boolean(card));
  if (cards.length === 0) throw new RoutineExportError(routine.title, 'This routine has no cards to export.');

  // Preflight every card before writing any file, so a routine never exports partially.
  const prepared: { card: Card; frame: PublicFrame; filename: string }[] = [];
  const routineSlug = slugify(routine.title, 'routine');
  cards.forEach((card, index) => {
    const title = localizedBlocks(card.title, state.display.language)[0]?.text ?? card.title.en ?? card.title.zh;
    const { frame, issues } = frameIssuesFromCard(card, state.display, dataUrls);
    if (issues.length > 0 || !frame) {
      throw new RoutineExportError(title || card.id, issues[0]?.message ?? 'The card cannot be exported.');
    }
    const preflight = preflightFrame(frame);
    if (!preflight.ok) throw new RoutineExportError(title || card.id, preflight.message ?? 'Text does not fit.');
    const number = String(index + 1).padStart(2, '0');
    prepared.push({
      card,
      frame,
      filename: `signal-${routineSlug}-${number}-${slugify(title, 'card')}.png`,
    });
  });

  const files: RenderedFile[] = [];
  for (let index = 0; index < prepared.length; index += 1) {
    onProgress?.(index + 1, prepared.length);
    const item = prepared[index];
    const canvas = await renderFrameToCanvas(item.frame, locale);
    const blob = await canvasToPngBlob(canvas);
    downloadBlob(blob, item.filename);
    files.push({ filename: item.filename, width: EXPORT_WIDTH, height: EXPORT_HEIGHT });
    // A short gap keeps browsers from collapsing multiple download requests.
    await new Promise((resolve) => window.setTimeout(resolve, 180));
  }
  return files;
}

export function displayIssues(display: Display, dataUrls: ReadonlyMap<string, string>): ValidationIssue[] {
  return projectDisplayFrame(display, dataUrls).issues;
}
