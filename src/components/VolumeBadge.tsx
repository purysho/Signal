import type { Volume } from '../domain/types';
import { translate, volumeLabel } from '../locales';
import type { Locale } from '../domain/types';

const LEVELS: Record<Volume, number> = { silent: 0, whisper: 1, conversation: 2, presentation: 3 };

export function VolumeBars({ volume, className }: { volume: Volume | undefined; className?: string }) {
  if (!volume) return null;
  return (
    <span className={`volume-bars ${className ?? ''}`} aria-hidden="true">
      {[0, 1, 2, 3].map((bar) => (
        <i key={bar} data-on={bar <= LEVELS[volume] ? 'true' : 'false'} style={{ height: `${8 + bar * 4}px` }} />
      ))}
    </span>
  );
}

export function VolumeBadge({ volume, locale }: { volume: Volume | undefined; locale: Locale }) {
  if (!volume) return null;
  const label = volumeLabel(locale, volume);
  return (
    <span className="volume-badge" aria-label={translate(locale, 'volume.aria', { volume: label })}>
      <VolumeBars volume={volume} />
      <span>{label}</span>
    </span>
  );
}
