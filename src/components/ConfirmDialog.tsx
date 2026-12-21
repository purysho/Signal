import { Modal } from './Modal';
import { translate, type TranslationKey } from '../locales';
import type { Locale } from '../domain/types';

interface ConfirmDialogProps {
  locale: Locale;
  title: string;
  body: string;
  extra?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

export function ConfirmDialog({
  locale,
  title,
  body,
  extra,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  danger = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      size="small"
      closeLabel={cancelLabel}
      footer={
        <>
          <button type="button" className="button button--ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button ${danger ? 'button--danger' : 'button--primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{body}</p>
      {extra && <p className="confirm-extra">{extra}</p>}
      <span className="sr-only">{translate(locale, 'brand.name' as TranslationKey)}</span>
    </Modal>
  );
}
