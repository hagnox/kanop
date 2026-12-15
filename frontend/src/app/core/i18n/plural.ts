// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';

/** Picks `<base>One` or `<base>Other` with the plural rules of the active language. */
export function pluralKey(transloco: TranslocoService, base: string, value: number): string {
  const rule = new Intl.PluralRules(transloco.getActiveLang()).select(value);
  return `${base}${rule === 'one' ? 'One' : 'Other'}`;
}
