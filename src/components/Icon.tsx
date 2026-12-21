import type { CSSProperties } from 'react';
import { iconMarkup } from '../domain/iconArt';

interface IconProps {
  iconId: string;
  size?: number;
  className?: string;
  title?: string;
  style?: CSSProperties;
}

/** Renders only static, allowlisted Signal SVG markup — never raw imported markup. */
export function Icon({ iconId, size = 32, className, title, style }: IconProps) {
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      color="currentColor"
      strokeWidth={4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: iconMarkup(iconId) }}
    />
  );
}

export function SignalLogo({ size = 36, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className="signal-logo" aria-label="Signal">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect width="48" height="48" rx="14" fill="#173047" />
        <circle cx="24" cy="25" r="14" fill="#187D78" />
        <circle cx="24" cy="25" r="6.5" fill="#F7F5EF" />
        <circle cx="24" cy="25" r="2.8" fill="#E9B44C" />
        <path d="M17 12a11 11 0 0 1 14 0" fill="none" stroke="#F7F5EF" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {withWordmark && <span className="signal-logo__word">Signal</span>}
    </span>
  );
}
