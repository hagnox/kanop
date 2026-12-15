// SPDX-License-Identifier: AGPL-3.0-only
export function formatDate(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(`${iso}T00:00:00`));
}

export function formatRange(start: string, end: string, lang: string): string {
  return `${formatDate(start, lang)} - ${formatDate(end, lang)}`;
}
