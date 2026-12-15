// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { guardDiscard } from '../../../../core/discard-guard';
import { validationMessage } from '../../../../core/form-error';

/** The server's limit on a page title. */
export const DOC_TITLE_MAX = 255;

export interface DocTitleData {
  /** The current title when renaming, empty for a new page. */
  title: string;
  submitKey: string;
  /** Label of the field; a page title by default. */
  labelKey?: string;
  /** Longest value; a page title's limit by default. */
  max?: number;
}

/**
 * Asks for the title of a new page or the new title of a page (or another one-line name, such as a
 * space's); answers the trimmed text.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
    TuiTextfield,
  ],
  selector: 'kn-doc-title-dialog',
  styleUrl: './doc-title-dialog.scss',
  templateUrl: './doc-title-dialog.html',
})
export class DocTitleDialog {
  private readonly context = injectContext<TuiDialogContext<string, DocTitleData>>();
  private readonly transloco = inject(TranslocoService);
  protected readonly data = this.context.data;
  protected readonly max = this.data.max ?? DOC_TITLE_MAX;
  protected readonly labelKey = this.data.labelKey ?? 'docs.tree.titleLabel';
  protected readonly control = new FormControl(this.data.title, {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(this.max)],
  });
  protected readonly submitted = signal(false);
  private readonly value = toSignal(this.control.valueChanges, { initialValue: this.data.title });
  protected readonly error = computed(() => {
    const value = this.value();
    if (!this.submitted()) {
      return null;
    }
    return value.trim() === ''
      ? this.transloco.translate('validation.required')
      : validationMessage(this.transloco, this.control.errors);
  });

  constructor() {
    guardDiscard(this.context, () => this.control.dirty);
  }

  /** Renaming usually replaces the whole title: start with it selected. */
  protected selectAll(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (this.error() === null) {
      this.context.completeWith(this.control.value.trim());
    }
  }
}
