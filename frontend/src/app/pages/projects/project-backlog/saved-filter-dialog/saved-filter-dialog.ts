// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../../core/api-error';
import { SavedFilterApi } from '../../../../core/backlog/saved-filter-api';
import { guardDiscard } from '../../../../core/discard-guard';
import { validationMessage } from '../../../../core/form-error';
import {
  MAX_SAVED_FILTER_NAME,
  SavedCriteria,
  SavedFilter,
  SavedFilterRequest,
} from '../../../../model/saved-filter';

export interface SavedFilterDialogData {
  projectId: number;
  /** Product Owner or Scrum Master: offers to share the filter with the project. */
  canShare: boolean;
  /** The criteria to save; for an existing filter, its own. */
  criteria: SavedCriteria;
  /** The filter renamed; absent to save a new one. */
  filter?: SavedFilter;
}

/** Names a backlog filter, new or existing, and shares it when the caller may. */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiCheckbox,
    TuiError,
    TuiForm,
    TuiInput,
    TuiLabel,
  ],
  selector: 'kn-saved-filter-dialog',
  styleUrl: './saved-filter-dialog.scss',
  templateUrl: './saved-filter-dialog.html',
})
export class SavedFilterDialog {
  private readonly api = inject(SavedFilterApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<SavedFilter, SavedFilterDialogData>>();
  protected readonly data = this.context.data;
  protected readonly maxName = MAX_SAVED_FILTER_NAME;

  protected readonly form = new FormGroup({
    name: new FormControl(this.data.filter?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(MAX_SAVED_FILTER_NAME)],
    }),
    shared: new FormControl(this.data.filter?.shared ?? false, { nonNullable: true }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  private readonly nameTaken = signal(false);
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.SAVED_FILTER_NAME_TAKEN');
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors)
      : null;
  });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    this.form.controls.name.valueChanges.subscribe(() => this.nameTaken.set(false));
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    this.form.controls.name.setValue(this.form.controls.name.value.trim(), { emitEvent: false });
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    const { name, shared } = this.form.getRawValue();
    const request: SavedFilterRequest = { ...this.data.criteria, name, shared };
    const filter = this.data.filter;
    const call: Observable<SavedFilter> = filter
      ? this.api.update(this.data.projectId, filter.id, request)
      : this.api.create(this.data.projectId, request);
    call.subscribe({
      next: (saved) => this.context.completeWith(saved),
      error: (error: unknown) => {
        this.loading.set(false);
        const code = apiError(error).code;
        if (code === 'SAVED_FILTER_NAME_TAKEN') {
          this.nameTaken.set(true);
          // Marks the field invalid too, so it is styled and announced like a local error.
          this.form.controls.name.setErrors({ taken: true });
          this.form.controls.name.markAsTouched();
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), {
            appearance: 'negative',
            label: this.transloco.translate('backlog.savedFilters.saveFailed'),
          })
          .subscribe();
      },
    });
  }
}
