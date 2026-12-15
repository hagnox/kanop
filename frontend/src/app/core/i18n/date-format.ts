// SPDX-License-Identifier: AGPL-3.0-only
import { Provider, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { TUI_DATE_FORMAT, TuiDateFormatSettings } from '@taiga-ui/core';

const FORMATS: Record<string, TuiDateFormatSettings> = {
  en: { mode: 'mm/dd/yyyy', separator: '/' },
  fr: { mode: 'dd/mm/yyyy', separator: '/' },
};

export function provideDateFormat(): Provider {
  return {
    provide: TUI_DATE_FORMAT,
    useFactory: () => {
      const transloco = inject(TranslocoService);
      const lang = toSignal(transloco.langChanges$, { initialValue: transloco.getActiveLang() });
      return computed(() => FORMATS[lang()] ?? FORMATS['en']);
    },
  };
}
