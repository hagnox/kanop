// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed } from '@angular/core';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, type TuiDialogContext } from '@taiga-ui/core';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';

export interface ConfirmDialogData {
  content: string;
  yes: string;
  no: string;
  appearance: 'primary' | 'primary-destructive';
}

/**
 * Confirmation laid out like the app's form dialogs (`tuiForm` footer, secondary Cancel). Taiga's
 * `TUI_CONFIRM` always focuses the confirming button; a destructive confirmation here starts on
 * Cancel so that Enter does not run it by accident.
 */
@Component({
  imports: [TuiAutoFocus, TuiButton, TuiForm],
  selector: 'kn-confirm-dialog',
  styleUrl: './confirm-dialog.scss',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  protected readonly context = injectContext<TuiDialogContext<boolean, ConfirmDialogData>>();
  protected readonly data = this.context.data;
  protected readonly destructive = computed(() => this.data.appearance === 'primary-destructive');
}
