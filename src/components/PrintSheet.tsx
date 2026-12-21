import type { Locale, PublicFrame } from '../domain/types';
import { StageView } from './StageView';

interface PrintSheetProps {
  locale: Locale;
  frames: PublicFrame[];
  title: string;
}

/**
 * Print-only slides. Hidden on screen; when the browser prints, the app shell is
 * hidden and each frame becomes one landscape page rendered by the same
 * StageView used on the projector, so what prints matches what learners see.
 */
export function PrintSheet({ locale, frames, title }: PrintSheetProps) {
  if (frames.length === 0) return null;
  return (
    <div className="print-sheet" aria-hidden="true" data-testid="print-sheet" data-print-title={title}>
      {frames.map((frame, index) => (
        <section className="print-page" key={index}>
          <div className="print-page__viewport">
            <StageView frame={frame} locale={locale} />
          </div>
        </section>
      ))}
    </div>
  );
}
