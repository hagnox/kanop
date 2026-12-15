// SPDX-License-Identifier: AGPL-3.0-only
import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { numberFormat } from './number-format';

/**
 * Read-only numbers in the active language (`numberFormat`). Impure so the text follows a
 * language switch, which is not an input of the pipe.
 */
@Pipe({
  name: 'localizedNumber',
  pure: false,
})
export class LocalizedNumberPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);
  private lang = '';
  private format = numberFormat('en').format;

  transform(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '';
    }
    const lang = this.transloco.getActiveLang();
    if (lang !== this.lang) {
      this.lang = lang;
      this.format = numberFormat(lang).format;
    }
    return this.format(value);
  }
}
