// SPDX-License-Identifier: AGPL-3.0-only
const UNITS: { unit: Intl.RelativeTimeFormatUnit; seconds: number; below: number }[] = [
  { unit: 'minute', seconds: 60, below: 3600 },
  { unit: 'hour', seconds: 3600, below: 86400 },
  { unit: 'day', seconds: 86400, below: 604800 },
  { unit: 'week', seconds: 604800, below: 2419200 },
];

/** The date alone in the short local form ("11/17/26", "17/11/2026"), for dense tables. */
export function formatShortDate(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'short' }).format(new Date(iso));
}

/** The date alone with the month spelled out ("Dec 20, 2026", "20 déc. 2026"). */
export function formatDate(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(iso));
}

/** Date and time; in `timeZone` (an IANA zone such as the project's) when given, else the browser's. */
export function formatDateTime(iso: string, lang: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(lang, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso));
}

/** "5 minutes ago" up to four weeks back, then the absolute date. */
export function formatRelative(iso: string, lang: string, now: number): string {
  const elapsed = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const format = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (elapsed < 60) {
    return format.format(0, 'second');
  }
  const match = UNITS.find(({ below }) => elapsed < below);
  return match
    ? format.format(-Math.floor(elapsed / match.seconds), match.unit)
    : formatDate(iso, lang);
}
