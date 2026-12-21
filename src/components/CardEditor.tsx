import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { makeId } from '../domain/builtins';
import { CUSTOM_ICON_IDS } from '../domain/iconArt';
import {
  MAX_INSTRUCTION_LENGTH,
  MAX_TITLE_LENGTH,
  SHORTCUT_KEYS,
  VOLUME_LEVELS,
  type Card,
  type Locale,
  type ShortcutKey,
  type Volume,
} from '../domain/types';
import { ImageProcessingError, processImageFile } from '../lib/assets';
import type { AssetRecord } from '../lib/storage';
import { translate, type TranslationKey } from '../locales';
import { Icon } from './Icon';
import { Modal } from './Modal';

export interface CardSavePayload {
  card: Card;
  pendingAsset: AssetRecord | null;
  shortcutKey: ShortcutKey | null;
}

interface CardEditorProps {
  locale: Locale;
  card: Card | null;
  assets: AssetRecord[];
  existingShortcut: ShortcutKey | null;
  totalImageBytes: number;
  isWriter: boolean;
  onSave: (payload: CardSavePayload) => void;
  onClose: () => void;
}

function localisedImageError(locale: Locale, error: unknown): string {
  if (error instanceof ImageProcessingError) {
    if (error.code === 'asset_mime' || error.code === 'asset_mime_mismatch') return translate(locale, 'editor.imageErrors.mime');
    if (error.code === 'asset_size' || error.code === 'asset_empty') return translate(locale, 'editor.imageErrors.size');
    if (error.code === 'assets_total') return translate(locale, 'editor.imageErrors.total');
    if (error.code === 'image_decode' || error.code === 'asset_data_url' || error.code === 'asset_base64') {
      return translate(locale, 'editor.imageErrors.decode');
    }
    return translate(locale, 'editor.imageErrors.generic', { message: error.message });
  }
  return translate(locale, 'editor.imageErrors.generic', {
    message: error instanceof Error ? error.message : 'Unknown error',
  });
}

export function CardEditor({
  locale,
  card,
  assets,
  existingShortcut,
  totalImageBytes,
  isWriter,
  onSave,
  onClose,
}: CardEditorProps) {
  const [titleEn, setTitleEn] = useState(card?.title.en ?? '');
  const [titleZh, setTitleZh] = useState(card?.title.zh ?? '');
  const [instructionEn, setInstructionEn] = useState(card?.instruction.en ?? '');
  const [instructionZh, setInstructionZh] = useState(card?.instruction.zh ?? '');
  const [iconId, setIconId] = useState(card?.iconId ?? 'star');
  const [volume, setVolume] = useState<Volume | ''>(card?.volume ?? '');
  const [shortcutKey, setShortcutKey] = useState<ShortcutKey | ''>(existingShortcut ?? '');
  const [pendingAsset, setPendingAsset] = useState<AssetRecord | null>(null);
  const [removeExistingAsset, setRemoveExistingAsset] = useState(false);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeLabel = translate(locale, 'editor.close');

  const existingAsset = card?.assetId ? assets.find((asset) => asset.id === card.assetId) ?? null : null;
  const activeAsset = pendingAsset ?? (removeExistingAsset ? null : existingAsset);

  useEffect(() => {
    if (pendingAsset) {
      const url = URL.createObjectURL(pendingAsset.blob);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    if (!removeExistingAsset && existingAsset) {
      const url = URL.createObjectURL(existingAsset.blob);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
    return undefined;
  }, [pendingAsset, removeExistingAsset, existingAsset]);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageError(null);
    setImageProcessing(true);
    try {
      const replaceableBytes = existingAsset && !pendingAsset ? existingAsset.size : 0;
      const record = await processImageFile(file, Math.max(0, totalImageBytes - replaceableBytes));
      setPendingAsset(record);
      setRemoveExistingAsset(false);
    } catch (error) {
      setImageError(localisedImageError(locale, error));
    } finally {
      setImageProcessing(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isWriter) return;
    const title = { en: titleEn.trim(), zh: titleZh.trim() };
    const instruction = { en: instructionEn.trim(), zh: instructionZh.trim() };
    if (!title.en && !title.zh) {
      setFormError(translate(locale, 'editor.titleRequired'));
      return;
    }
    if (!instruction.en && !instruction.zh) {
      setFormError(translate(locale, 'editor.instructionRequired'));
      return;
    }
    const base: Card = card
      ? { ...card, title: { ...card.title }, instruction: { ...card.instruction } }
      : {
          id: makeId('card'),
          kind: 'custom',
          iconId,
          title: { en: '', zh: '' },
          instruction: { en: '', zh: '' },
        };
    base.title = title;
    base.instruction = instruction;
    if (card?.kind === 'builtin') {
      base.iconId = card.iconId;
    } else {
      base.iconId = iconId;
    }
    if (volume) base.volume = volume;
    else delete base.volume;
    const assetId = pendingAsset ? pendingAsset.id : removeExistingAsset ? null : card?.assetId;
    if (assetId) base.assetId = assetId;
    else delete base.assetId;
    onSave({
      card: base,
      pendingAsset,
      shortcutKey: shortcutKey ? (shortcutKey as ShortcutKey) : null,
    });
  }

  const isBuiltin = card?.kind === 'builtin';
  const modalTitle = translate(locale, card ? 'editor.editTitle' : 'editor.newTitle');
  const titleZhMissing = titleZh.trim().length === 0 && titleEn.trim().length > 0;
  const titleEnMissing = titleEn.trim().length === 0 && titleZh.trim().length > 0;
  const instructionZhMissing = instructionZh.trim().length === 0 && instructionEn.trim().length > 0;
  const instructionEnMissing = instructionEn.trim().length === 0 && instructionZh.trim().length > 0;

  return (
    <Modal
      title={modalTitle}
      onClose={onClose}
      size="large"
      closeLabel={closeLabel}
      footer={
        <>
          <button type="button" className="button button--ghost" onClick={onClose}>
            {translate(locale, 'editor.cancel')}
          </button>
          <button
            type="submit"
            form="card-editor-form"
            className="button button--primary"
            disabled={!isWriter || imageProcessing}
          >
            {translate(locale, 'editor.save')}
          </button>
        </>
      }
    >
      <form id="card-editor-form" className="card-editor" onSubmit={handleSubmit} noValidate>
        <div className="card-editor__intro">
          <div className="card-editor__badge">
            <Icon iconId={isBuiltin ? card.iconId : iconId} size={30} />
            <span>{translate(locale, isBuiltin ? 'editor.builtinNote' : 'editor.customNote')}</span>
          </div>
          <p>{translate(locale, 'editor.subtitle')}</p>
        </div>

        <fieldset className="editor-fieldset">
          <legend>{translate(locale, 'editor.titleEn')} / {translate(locale, 'editor.titleZh')}</legend>
          <div className="editor-grid editor-grid--two">
            <label className="field">
              <span className="field__label">{translate(locale, 'editor.titleEn')}</span>
              <input
                type="text"
                aria-label={translate(locale, 'editor.titleEn')}
                value={titleEn}
                maxLength={MAX_TITLE_LENGTH}
                lang="en-GB"
                onChange={(event) => {
                  setTitleEn(event.target.value);
                  setFormError(null);
                }}
                placeholder={translate(locale, 'editor.placeholder.titleEn')}
                autoComplete="off"
              />
              <span className="field__meta">
                <span className={titleEnMissing ? 'field__warning' : ''}>
                  {titleEnMissing ? translate(locale, 'editor.missingEnTitle') : '\u00a0'}
                </span>
                <span>{translate(locale, 'editor.counter', { count: titleEn.length, max: MAX_TITLE_LENGTH })}</span>
              </span>
            </label>
            <label className="field">
              <span className="field__label">{translate(locale, 'editor.titleZh')}</span>
              <input
                type="text"
                aria-label={translate(locale, 'editor.titleZh')}
                value={titleZh}
                maxLength={MAX_TITLE_LENGTH}
                lang="zh-Hans"
                onChange={(event) => {
                  setTitleZh(event.target.value);
                  setFormError(null);
                }}
                placeholder={translate(locale, 'editor.placeholder.titleZh')}
                autoComplete="off"
              />
              <span className="field__meta">
                <span className={titleZhMissing ? 'field__warning' : ''}>
                  {titleZhMissing ? translate(locale, 'editor.missingZhTitle') : '\u00a0'}
                </span>
                <span>{translate(locale, 'editor.counter', { count: titleZh.length, max: MAX_TITLE_LENGTH })}</span>
              </span>
            </label>
          </div>
        </fieldset>

        <fieldset className="editor-fieldset">
          <legend>{translate(locale, 'editor.instructionEn')} / {translate(locale, 'editor.instructionZh')}</legend>
          <div className="editor-grid editor-grid--two">
            <label className="field">
              <span className="field__label">{translate(locale, 'editor.instructionEn')}</span>
              <textarea
                rows={4}
                aria-label={translate(locale, 'editor.instructionEn')}
                value={instructionEn}
                maxLength={MAX_INSTRUCTION_LENGTH}
                lang="en-GB"
                onChange={(event) => {
                  setInstructionEn(event.target.value);
                  setFormError(null);
                }}
                placeholder={translate(locale, 'editor.placeholder.instructionEn')}
              />
              <span className="field__meta">
                <span className={instructionEnMissing ? 'field__warning' : ''}>
                  {instructionEnMissing ? translate(locale, 'editor.missingEnInstruction') : '\u00a0'}
                </span>
                <span>
                  {translate(locale, 'editor.counter', { count: instructionEn.length, max: MAX_INSTRUCTION_LENGTH })}
                </span>
              </span>
            </label>
            <label className="field">
              <span className="field__label">{translate(locale, 'editor.instructionZh')}</span>
              <textarea
                rows={4}
                aria-label={translate(locale, 'editor.instructionZh')}
                value={instructionZh}
                maxLength={MAX_INSTRUCTION_LENGTH}
                lang="zh-Hans"
                onChange={(event) => {
                  setInstructionZh(event.target.value);
                  setFormError(null);
                }}
                placeholder={translate(locale, 'editor.placeholder.instructionZh')}
              />
              <span className="field__meta">
                <span className={instructionZhMissing ? 'field__warning' : ''}>
                  {instructionZhMissing ? translate(locale, 'editor.missingZhInstruction') : '\u00a0'}
                </span>
                <span>
                  {translate(locale, 'editor.counter', { count: instructionZh.length, max: MAX_INSTRUCTION_LENGTH })}
                </span>
              </span>
            </label>
          </div>
        </fieldset>
        <p className="editor-hint">
          <span aria-hidden="true">ⓘ</span> {translate(locale, 'editor.translationHint')}
        </p>

        <div className="editor-grid editor-grid--two">
          <fieldset className="editor-fieldset">
            <legend>{translate(locale, 'editor.iconLabel')}</legend>
            {isBuiltin ? (
              <div className="icon-locked">
                <span className="icon-choice icon-choice--selected">
                  <Icon iconId={card.iconId} size={28} />
                </span>
                <span>{translate(locale, 'editor.builtinIconNote')}</span>
              </div>
            ) : (
              <div className="icon-picker" role="radiogroup" aria-label={translate(locale, 'editor.iconLabel')}>
                {CUSTOM_ICON_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={iconId === id}
                    aria-label={translate(locale, 'editor.iconNamed', { icon: id })}
                    className={`icon-choice${iconId === id ? ' icon-choice--selected' : ''}`}
                    onClick={() => setIconId(id)}
                  >
                    <Icon iconId={id} size={26} />
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="editor-fieldset">
            <legend>{translate(locale, 'editor.imageLabel')}</legend>
            <div className="image-picker">
              {previewUrl ? (
                <div className="image-picker__preview">
                  <img src={previewUrl} alt="" />
                </div>
              ) : (
                <div className="image-picker__placeholder" aria-hidden="true">
                  <Icon iconId="image" size={30} />
                </div>
              )}
              <div className="image-picker__actions">
                <input
                  ref={fileInputRef}
                  id="card-image-input"
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={onFileChange}
                  disabled={imageProcessing}
                />
                <button
                  type="button"
                  className="button button--soft button--small"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={imageProcessing}
                >
                  {imageProcessing
                    ? translate(locale, 'editor.imageProcessing')
                    : translate(locale, activeAsset ? 'editor.imageReplace' : 'editor.imageChoose')}
                </button>
                {activeAsset && (
                  <button
                    type="button"
                    className="button button--ghost button--small"
                    onClick={() => {
                      setPendingAsset(null);
                      setRemoveExistingAsset(true);
                      setImageError(null);
                    }}
                  >
                    {translate(locale, 'editor.imageRemove')}
                  </button>
                )}
                <p className="field__hint">{translate(locale, 'editor.imageHint')}</p>
                {pendingAsset && <p className="field__success">{translate(locale, 'editor.imagePending')}</p>}
                {imageError && (
                  <p className="field__error" role="alert">
                    {imageError}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
        </div>

        <div className="editor-grid editor-grid--two">
          <label className="field">
            <span className="field__label">{translate(locale, 'editor.volumeLabel')}</span>
            <select value={volume} onChange={(event) => setVolume(event.target.value as Volume | '')}>
              <option value="">{translate(locale, 'volume.none')}</option>
              {VOLUME_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {translate(locale, `volume.${level}` as TranslationKey)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{translate(locale, 'editor.shortcutLabel')}</span>
            <select
              value={shortcutKey}
              onChange={(event) => setShortcutKey(event.target.value as ShortcutKey | '')}
            >
              <option value="">{translate(locale, 'editor.shortcutNone')}</option>
              {SHORTCUT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
            <span className="field__hint">{translate(locale, 'editor.shortcutHelp')}</span>
          </label>
        </div>

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
      </form>
    </Modal>
  );
}
