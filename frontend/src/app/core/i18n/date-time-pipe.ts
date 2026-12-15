// SPDX-License-Identifier: AGPL-3.0-only
import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { formatDate, formatDateTime, formatRelative, formatShortDate } from './date-time';

/**
 * `'full'` date and time, `'short'` date alone, `'date'` date alone with the month spelled out,
 * `'relative'` "5 minutes ago" (then the date).
 */
export type DateTimeStyle = 'full' | 'short' | 'date' | 'relative';

/**
 * Date and time in one of the styles. Impure so dates follow language switches; the last result is
 * cached per value, style and language, so a relative date is as of its first display.
 */
@Pipe({
  name: 'dateTime',
  pure: false,
})
export class DateTimePipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);
  private key = '';
  private text = '';

  transform(value: string | null | undefined, style: DateTimeStyle = 'full'): string {
    if (!value) {
      return '';
    }
    const lang = this.transloco.getActiveLang();
    const key = `${lang}|${style}|${value}`;
    if (key !== this.key) {
      this.key = key;
      this.text = format(value, style, lang);
    }
    return this.text;
  }
}

function format(value: string, style: DateTimeStyle, lang: string): string {
  switch (style) {
    case 'short':
      return formatShortDate(value, lang);
    case 'date':
      return formatDate(value, lang);
    case 'relative':
      return formatRelative(value, lang, Date.now());
    default:
      return formatDateTime(value, lang);
  }
}
