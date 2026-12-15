// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable, filter } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from '../shared/confirm-dialog/confirm-dialog';

export type ConfirmAppearance = ConfirmDialogData['appearance'];

const CONFIRM = new PolymorpheusComponent(ConfirmDialog);

export function confirmAction(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  titleKey: string,
  contentKey: string,
  params?: Record<string, string>,
  yesKey = 'common.confirm',
  appearance: ConfirmAppearance = 'primary',
  noKey = 'common.cancel',
): Observable<boolean> {
  return dialogs
    .open<boolean>(CONFIRM, {
      label: transloco.translate(titleKey, params),
      size: 's',
      data: {
        content: transloco.translate(contentKey, params),
        yes: transloco.translate(yesKey, params),
        no: transloco.translate(noKey, params),
        appearance,
      } satisfies ConfirmDialogData,
    })
    .pipe(filter(Boolean));
}
