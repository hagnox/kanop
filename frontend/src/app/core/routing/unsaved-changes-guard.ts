// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService } from '@taiga-ui/core';
import { Observable, defaultIfEmpty } from 'rxjs';
import { confirmDiscard } from '../discard-guard';

/** A routed page holding a form the user may leave with unsaved changes. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
  /** Asks in its own way (e.g. save or drop several drafts); emits whether to leave. */
  confirmLeave?(): Observable<boolean>;
}

/** Routed-page counterpart of the dialogs' discard guard: asks before leaving a dirty form. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component?.hasUnsavedChanges()
    ? true
    : component.confirmLeave
      ? component.confirmLeave()
      : confirmDiscard(inject(TuiDialogService), inject(TranslocoService)).pipe(
          defaultIfEmpty(false),
        );
