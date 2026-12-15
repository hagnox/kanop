// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { DocSpaceApi } from '../../../core/docs/doc-space-api';
import { validationMessage } from '../../../core/form-error';
import { DocSpace } from '../../../model/doc-space';
import { PROJECT_KEY_PATTERN } from '../../../model/project';

/** The server's limit on a space name. */
export const DOC_SPACE_NAME_MAX = 200;

type Field = 'key' | 'name';

/** Creates a documentation space (administrators); answers the new space. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
  ],
  selector: 'kn-space-create-dialog',
  styleUrl: './space-create-dialog.scss',
  templateUrl: './space-create-dialog.html',
})
export class SpaceCreateDialog {
  private readonly api = inject(DocSpaceApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<DocSpace>>();

  protected readonly form = new FormGroup({
    key: new FormControl('', {
      nonNullable: true,
      // Space keys share the project keys' rule and namespace.
      validators: [
        Validators.required,
        Validators.maxLength(10),
        Validators.pattern(PROJECT_KEY_PATTERN),
      ],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(DOC_SPACE_NAME_MAX)],
    }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly keyTaken = signal(false);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly keyError = computed(() =>
    this.keyTaken() ? this.transloco.translate('errors.DOC_SPACE_KEY_TAKEN') : this.error('key'),
  );
  protected readonly nameError = computed(() => this.error('name'));

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected uppercaseKey(): void {
    const control = this.form.controls.key;
    this.keyTaken.set(false);
    const upper = control.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (upper !== control.value) {
      control.setValue(upper);
    }
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading()) {
      return;
    }
    const { key, name } = this.form.getRawValue();
    this.loading.set(true);
    this.api.create({ key, name: name.trim() }).subscribe({
      next: (space) => this.context.completeWith(space),
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (code === 'DOC_SPACE_KEY_TAKEN') {
          this.keyTaken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('spaces.create.failed'),
          })
          .subscribe();
      },
    });
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors, 'validation.projectKey')
      : null;
  }
}
