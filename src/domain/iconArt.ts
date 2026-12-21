/**
 * Original Signal icon artwork. Every entry is static, hand-authored SVG markup;
 * user or import data only selects a key from this allowlist.
 */
export const CUSTOM_ICON_IDS = [
  'star',
  'heart',
  'home',
  'clock',
  'book',
  'pencil',
  'question',
  'music',
  'leaf',
  'sun',
  'smile',
  'ball',
] as const;

export const ICON_ART: Record<string, string> = {
  listen:
    '<path d="M25 46c-7-4-10-11-10-18a17 17 0 0 1 34 0c0 12-8 16-8 24 0 5-4 8-9 8-5 0-8-3-10-7"/><path d="M26 30a7 7 0 0 1 14 0c0 6-5 8-7 13"/><path d="M8 22a24 24 0 0 1 10-15M56 22a24 24 0 0 0-10-15" opacity=".55"/>',
  read: '<path d="M8 17c9-2 17 1 24 7 7-6 15-9 24-7v33c-9-2-17 1-24 7-7-6-15-9-24-7V17Z"/><path d="M32 24v33"/><path d="M15 27c4 0 7 1 10 3M15 35c4 0 7 1 10 3M39 30c3-2 6-3 10-3M39 38c3-2 6-3 10-3" opacity=".6"/>',
  speak:
    '<path d="M9 13h33a6 6 0 0 1 6 6v19a6 6 0 0 1-6 6H27L16 54v-10h-7a6 6 0 0 1-6-6V19a6 6 0 0 1 6-6Z"/><path d="M53 24c4 5 4 12 0 17M58 18c8 9 8 22 0 31" opacity=".8"/>',
  write:
    '<path d="M12 50l4-13L43 10a5 5 0 0 1 7 0l4 4a5 5 0 0 1 0 7L27 48l-15 2Z"/><path d="M38 15l11 11M16 37l11 11"/><path d="M8 58h48" opacity=".55"/>',
  'pair-work':
    '<circle cx="21" cy="22" r="8"/><circle cx="45" cy="22" r="8"/><path d="M7 52c0-9 6-16 14-16s14 7 14 16M31 52c0-9 6-16 14-16s14 7 14 16" transform="translate(-1 0)"/><path d="M27 33c3-2 7-2 10 0" opacity=".75"/>',
  'group-work':
    '<circle cx="32" cy="17" r="7"/><circle cx="12" cy="25" r="6"/><circle cx="52" cy="25" r="6"/><path d="M20 51c0-9 5-15 12-15s12 6 12 15M3 51c0-7 4-12 10-12 2 0 4 .5 5 2M61 51c0-7-4-12-10-12-2 0-4 .5-5 2"/>',
  quiet:
    '<circle cx="32" cy="30" r="20"/><path d="M25 38c4-3 10-3 14 0M32 10V6"/><path d="M22 27h.1M42 27h.1" stroke-width="5"/>',
  stop: '<path d="M21 7h22l14 14v22L43 57H21L7 43V21L21 7Z"/><path d="M32 19v18"/><circle cx="32" cy="45" r="1.5" fill="currentColor"/>',
  think:
    '<path d="M22 50c-8-5-12-12-12-21a22 22 0 0 1 44 0c0 8-5 14-11 18v7H22v-4Z"/><circle cx="46" cy="14" r="4"/><circle cx="54" cy="7" r="2.5"/>',
  'hands-up':
    '<path d="M20 54V30a4 4 0 0 1 8 0V16a4 4 0 0 1 8 0v12-16a4 4 0 0 1 8 0v18-10a4 4 0 0 1 8 0v22c0 7-5 12-12 12H30c-5 0-10-4-10-10Z"/><path d="M20 36l-5-7a4 4 0 0 0-7 4l8 15" opacity=".75"/>',
  'tidy-up':
    '<path d="M9 27h46v28H9zM9 27l7-14h30l7 14"/><path d="M32 12v15M25 20l7 7 7-7"/><path d="M23 38h18" opacity=".55"/>',
  'line-up':
    '<circle cx="13" cy="18" r="5"/><path d="M5 51c0-11 3-16 8-16s8 5 8 16"/><circle cx="32" cy="18" r="5"/><path d="M24 51c0-11 3-16 8-16s8 5 8 16"/><circle cx="51" cy="18" r="5"/><path d="M43 51c0-11 3-16 8-16s8 5 8 16"/>',
  image: '<rect x="7" y="10" width="50" height="44" rx="6"/><circle cx="21" cy="24" r="4"/><path d="M8 46l14-13 9 9 9-11 16 15"/>',
  star: '<path d="M32 6l8 17 18 2-13 13 3 19-16-9-16 9 3-19L6 25l18-2 8-17Z"/>',
  heart: '<path d="M32 54S8 40 8 23c0-8 6-14 13-14 5 0 9 2 11 6 2-4 6-6 11-6 7 0 13 6 13 14 0 17-24 31-24 31Z"/>',
  home: '<path d="M8 31L32 9l24 22"/><path d="M14 27v28h36V27"/><path d="M26 55V38h12v17"/>',
  clock: '<circle cx="32" cy="32" r="24"/><path d="M32 17v16l11 7"/>',
  book: '<path d="M12 10h34a6 6 0 0 1 6 6v38H18a6 6 0 0 1-6-6V10Z"/><path d="M12 44h40M22 22h18M22 31h13"/>',
  pencil: '<path d="M12 52l5-15L44 10l10 10-27 27-15 5Z"/><path d="M36 18l10 10M17 37l10 10"/>',
  question: '<circle cx="32" cy="32" r="25"/><path d="M24 25c0-6 4-9 9-9s9 4 9 9c0 7-9 8-9 15"/><circle cx="33" cy="49" r="1.5" fill="currentColor"/>',
  music: '<path d="M25 46V14l27-6v31"/><circle cx="17" cy="47" r="9"/><circle cx="44" cy="40" r="9"/>',
  leaf: '<path d="M53 9C29 9 12 20 12 39c0 7 3 12 8 16 20-2 37-18 33-46Z"/><path d="M9 57c9-13 20-22 34-30"/>',
  sun: '<circle cx="32" cy="32" r="12"/><path d="M32 5v8M32 51v8M5 32h8M51 32h8M13 13l6 6M45 45l6 6M51 13l-6 6M19 45l-6 6"/>',
  smile: '<circle cx="32" cy="32" r="25"/><path d="M21 38c6 8 16 8 22 0"/><circle cx="23" cy="26" r="2" fill="currentColor"/><circle cx="41" cy="26" r="2" fill="currentColor"/>',
  ball: '<circle cx="32" cy="32" r="25"/><path d="M8 27c10 0 18-7 22-18M56 37c-10 0-18 7-22 18M17 49c7-5 10-12 10-21M47 15c-7 5-10 12-10 21"/>',
};

export function iconMarkup(iconId: string): string {
  return ICON_ART[iconId] ?? ICON_ART.star;
}

export function iconSvgDocument(iconId: string, stroke = '#173047', size = 64, _accent = '#E9B44C'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="${stroke}" color="${stroke}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${iconMarkup(iconId).replaceAll('currentColor', stroke)}</svg>`;
}

export function iconDataUrl(iconId: string, stroke = '#F7F5EF', background = '#187D78', size = 512): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${background}"/><g transform="translate(112 112) scale(4.5)" fill="none" stroke="${stroke}" color="${stroke}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${iconMarkup(iconId).replaceAll('currentColor', stroke)}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
