// SPDX-License-Identifier: AGPL-3.0-only
import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { pluralKey } from './plural';

/** Impure so the key follows language switches, like the transloco pipe it feeds. */
@Pipe({
  name: 'pluralKey',
  pure: false,
})
export class PluralKeyPipe implements PipeTransform {
  private readonly transloco = inject(TranslocoService);

  transform(base: string, value: number | null | undefined): string {
    return pluralKey(this.transloco, base, value ?? 0);
  }
}
