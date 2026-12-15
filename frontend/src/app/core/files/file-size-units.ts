// SPDX-License-Identifier: AGPL-3.0-only
import { Provider, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { TUI_DIGITAL_INFORMATION_UNITS } from '@taiga-ui/kit';
import { map } from 'rxjs';

type Units = readonly [string, string, string];

const UNITS: Readonly<Record<string, Units>> = {
  en: ['B', 'KB', 'MB'],
  fr: ['o', 'Ko', 'Mo'],
};

/**
 * Taiga writes file sizes in KiB / MiB in every language, while the limits Kanop states are in
 * MB / Mo: the files lists use the units of the texts, in the reader's language.
 */
export function provideFileSizeUnits(): Provider {
  return {
    provide: TUI_DIGITAL_INFORMATION_UNITS,
    useFactory: (): Signal<Units> => {
      const transloco = inject(TranslocoService);
      return toSignal(transloco.langChanges$.pipe(map((lang) => UNITS[lang] ?? UNITS['en'])), {
        initialValue: UNITS[transloco.getActiveLang()] ?? UNITS['en'],
      });
    },
  };
}
