import { useEffect } from 'react';
import type { Locale } from '../domain/types';
import { translate } from '../locales';

export interface ToastMessage {
  id: number;
  message: string;
  tone?: 'info' | 'success' | 'error';
}

interface ToastProps {
  toast: ToastMessage;
  locale: Locale;
  onDismiss: () => void;
}

export function Toast({ toast, locale, onDismiss }: ToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, toast.tone === 'error' ? 7000 : 4500);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.tone, onDismiss]);

  return (
    <div className={`toast toast--${toast.tone ?? 'info'}`} role="status" aria-live="polite">
      <span>{toast.message}</span>
      <button type="button" className="toast__close" onClick={onDismiss} aria-label={translate(locale, 'toast.dismiss')}>
        ×
      </button>
    </div>
  );
}
