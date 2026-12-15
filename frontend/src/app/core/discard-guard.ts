// SPDX-License-Identifier: AGPL-3.0-only
import { TranslocoService } from '@jsverse/transloco';
import { type TuiDialogContext, type TuiDialogOptions, TuiDialogService } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { confirmAction } from './confirm';

/**
 * Asks whether to drop unsaved changes: emits true on Discard, nothing on Keep editing. `content`
 * replaces the generic line under the question, e.g. to name what is discarded when several things
 * are open.
 */
export function confirmDiscard(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  content?: { key: string; params: Record<string, string> },
): Observable<boolean> {
  return confirmAction(
    dialogs,
    transloco,
    'common.discardTitle',
    content?.key ?? 'common.discardConfirm',
    content?.params,
    'common.discard',
    'primary-destructive',
    'common.keepEditing',
  );
}

/**
 * Passed as the dialog's `closable` and `dismissible` options: Taiga subscribes to it on
 * Escape, backdrop click or the close button and closes the dialog only when it emits true.
 */
export class DiscardGuard extends Observable<boolean> {
  private dirty: () => boolean = () => false;

  constructor(dialogs: TuiDialogService, transloco: TranslocoService) {
    super((subscriber) =>
      (this.dirty() ? confirmDiscard(dialogs, transloco) : of(true)).subscribe(subscriber),
    );
  }

  watch(dirty: () => boolean): void {
    this.dirty = dirty;
  }
}

export function discardGuardOptions(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
): Pick<TuiDialogOptions<unknown>, 'closable' | 'dismissible'> {
  const guard = new DiscardGuard(dialogs, transloco);
  return { closable: guard, dismissible: guard };
}

/** Called by the dialog content; a no-op when the opener did not pass `discardGuardOptions`. */
export function guardDiscard<O, I>(context: TuiDialogContext<O, I>, dirty: () => boolean): void {
  for (const option of [context.closable, context.dismissible]) {
    if (option instanceof DiscardGuard) {
      option.watch(dirty);
    }
  }
}
