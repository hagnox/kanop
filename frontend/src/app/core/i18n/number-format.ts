// SPDX-License-Identifier: AGPL-3.0-only
import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNumberFormatSettings } from '@taiga-ui/core';

export interface NumberFormat {
  /** For `[tuiNumberFormat]` on a number input: the language's separators, no zero padding. */
  readonly input: Partial<TuiNumberFormatSettings>;
  /** For read-only text: at most two decimals and the language's separators. */
  readonly format: (value: number) => string;
}

/**
 * The one number format of the app, read-only text and inputs alike (`Intl.NumberFormat`, at most
 * two decimals): en groups thousands with a comma and uses a point ("1,038.5"), fr uses a comma
 * decimal and a narrow no-break space for thousands ("1 038,5").
 */
export function numberFormat(lang: string): NumberFormat {
  const formatter = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const parts = formatter.formatToParts(1_000_000.1);
  const separator = (type: string, fallback: string): string =>
    parts.find((part) => part.type === type)?.value ?? fallback;
  return {
    input: {
      decimalSeparator: separator('decimal', '.'),
      thousandSeparator: separator('group', ','),
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
    format: (value) => formatter.format(value),
  };
}

export function injectNumberFormat(): Signal<NumberFormat> {
  const transloco = inject(TranslocoService);
  const lang = toSignal(transloco.langChanges$, { initialValue: transloco.getActiveLang() });
  return computed(() => numberFormat(lang()));
}
