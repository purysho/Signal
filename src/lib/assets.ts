import { makeId } from '../domain/builtins';
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MAX_TOTAL_IMAGE_BYTES,
  type AssetMeta,
} from '../domain/types';
import type { AssetRecord } from './storage';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export class ImageProcessingError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ImageProcessingError';
    this.code = code;
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function sniffImageMime(bytes: Uint8Array): AssetMeta['mime'] | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image data.'));
    reader.readAsDataURL(blob);
  });
}

/** Strictly parses a base64 image data URL without evaluating or fetching it. */
export function parseImageDataUrl(dataUrl: unknown): { mime: AssetMeta['mime']; bytes: Uint8Array; blob: Blob } {
  if (typeof dataUrl !== 'string') throw new ImageProcessingError('asset_data_url', 'Image data URL must be a string.');
  if (dataUrl.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 128) {
    throw new ImageProcessingError('asset_size', 'An embedded image exceeds the 5 MB limit before decoding.');
  }
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new ImageProcessingError('asset_data_url', 'Only base64 PNG, JPEG or WebP image data is accepted.');
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(match[2]);
  } catch {
    throw new ImageProcessingError('asset_base64', 'Image data is not valid base64.');
  }
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
    throw new ImageProcessingError('asset_size', 'Image bytes must be between 1 byte and 5 MB.');
  }
  const sniffed = sniffImageMime(bytes);
  if (!sniffed || sniffed !== match[1]) {
    throw new ImageProcessingError('asset_mime_mismatch', 'Image contents do not match the declared PNG, JPEG or WebP type.');
  }
  return { mime: sniffed, bytes, blob: new Blob([bytes], { type: sniffed }) };
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (!bitmap.width || !bitmap.height) throw new Error('empty');
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      throw new ImageProcessingError('image_decode', 'The image could not be decoded. Choose a different PNG, JPEG or WebP file.');
    }
  }
  if (typeof Image === 'undefined' || typeof URL === 'undefined') {
    throw new ImageProcessingError('image_decode', 'This environment cannot decode images.');
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('decode'));
      element.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('empty');
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new ImageProcessingError('image_decode', 'The image could not be decoded. Choose a different PNG, JPEG or WebP file.');
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageProcessingError('image_encode', 'The image could not be prepared for Signal.'))),
      mime,
      quality,
    );
  });
}

async function resizeDecoded(decoded: DecodedImage, preferredMime: AssetMeta['mime']): Promise<{ blob: Blob; width: number; height: number; mime: AssetMeta['mime'] }> {
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    decoded.close();
    throw new ImageProcessingError('image_canvas', 'Signal could not prepare the image canvas.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (preferredMime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(decoded.source, 0, 0, width, height);
  decoded.close();
  const outputMime: AssetMeta['mime'] = preferredMime === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  let blob = await canvasToBlob(canvas, outputMime, preferredMime === 'image/jpeg' ? 0.88 : 0.92);
  if (blob.type !== outputMime) {
    // Browsers without WebP canvas encoding fall back to PNG.
    blob = await canvasToBlob(canvas, 'image/png', 1);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new ImageProcessingError('asset_size', 'The resized image is still larger than 5 MB.');
  }
  const finalMime = sniffImageMime(new Uint8Array(await blob.arrayBuffer()));
  if (!finalMime) throw new ImageProcessingError('image_decode', 'The converted image could not be verified.');
  return { blob, width, height, mime: finalMime };
}

/**
 * Validates and locally decodes a teacher-selected image, then resizes it to fit
 * within 1024 px on its longest edge. No upload or remote service is involved.
 */
export async function processImageFile(file: File, existingTotalBytes: number): Promise<AssetRecord> {
  if (!ALLOWED_MIME.has(file.type)) {
    throw new ImageProcessingError('asset_mime', 'Choose a PNG, JPEG or WebP image. SVG uploads are not accepted.');
  }
  if (file.size <= 0) throw new ImageProcessingError('asset_empty', 'The selected image file is empty.');
  if (file.size > MAX_IMAGE_BYTES) throw new ImageProcessingError('asset_size', 'Each image must be 5 MB or smaller.');
  if (existingTotalBytes + file.size > MAX_TOTAL_IMAGE_BYTES) {
    throw new ImageProcessingError('assets_total', 'Custom images cannot exceed 30 MB in total. Remove an image before adding another.');
  }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const sniffed = sniffImageMime(head);
  if (!sniffed || sniffed !== file.type) {
    throw new ImageProcessingError('asset_mime_mismatch', 'The file contents do not match its image type.');
  }
  const decoded = await decodeImage(file);
  if (decoded.width * decoded.height > 40_000_000) {
    decoded.close();
    throw new ImageProcessingError('image_dimensions', 'That image is too large to decode safely. Use an image under 40 megapixels.');
  }
  const resized = await resizeDecoded(decoded, sniffed);
  return {
    id: makeId('asset'),
    name: file.name.slice(0, 120) || 'Custom image',
    mime: resized.mime,
    size: resized.blob.size,
    width: resized.width,
    height: resized.height,
    blob: resized.blob,
  };
}

/** Validates embedded import bytes, then decodes and normalises them to 1024 px. */
export async function validateImportedImage(
  id: string,
  name: string,
  dataUrl: unknown,
): Promise<AssetRecord> {
  try {
    const parsed = parseImageDataUrl(dataUrl);
    const decoded = await decodeImage(parsed.blob);
    const resized = await resizeDecoded(decoded, parsed.mime);
    return {
      id,
      name: name.slice(0, 120) || 'Imported image',
      mime: resized.mime,
      size: resized.blob.size,
      width: resized.width,
      height: resized.height,
      blob: resized.blob,
    };
  } catch (error) {
    if (error instanceof ImageProcessingError) throw error;
    throw new ImageProcessingError('image_decode', 'An embedded image could not be decoded.');
  }
}

export function totalAssetBytes(assets: Pick<AssetMeta, 'size'>[]): number {
  return assets.reduce((sum, asset) => sum + asset.size, 0);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
