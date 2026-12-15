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
  TuiDialogService,
  TuiLabel,
  TuiNotificationService,
  TuiNumberFormat,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputNumber, TuiTextarea } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { PolymorpheusComponent, injectContext } from '@taiga-ui/polymorpheus';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { discardGuardOptions, guardDiscard } from '../../../core/discard-guard';
import { TaskApi } from '../../../core/board/task-api';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { validationMessage } from '../../../core/form-error';
import { SprintTaskType, Task, TaskRequest } from '../../../model/task';
import { ColorPicker, optionalColorControl } from '../../../shared/color-picker/color-picker';

export interface TaskCreateData {
  projectId: number;
  sprintId: number;
  storyId: number | null;
  type: SprintTaskType | null;
}

/** Opens the dialog under `label`; emits the created task. */
export function openTaskCreateDialog(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  label: string,
  data: TaskCreateData,
): Observable<Task> {
  return dialogs.open<Task>(new PolymorpheusComponent(TaskCreateDialog), {
    ...discardGuardOptions(dialogs, transloco),
    label,
    size: 'm',
    data,
  });
}

@Component({
  imports: [
    ReactiveFormsModule,
    ColorPicker,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputNumber,
    TuiNumberFormat,
    TuiLabel,
    TuiTextarea,
  ],
  selector: 'kn-task-create-dialog',
  templateUrl: './task-create-dialog.html',
})
export class TaskCreateDialog {
  protected readonly numberFormat = injectNumberFormat();
  private readonly api = inject(TaskApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Task, TaskCreateData>>();
  protected readonly data = this.context.data;

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    estimation: new FormControl<number | null>(null, [Validators.min(0)]),
    color: optionalColorControl(),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly colorError = computed(() => this.error('color'));

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading()) {
      return;
    }
    const value = this.form.getRawValue();
    const request: TaskRequest = {
      name: value.name,
      description: value.description,
      notes: '',
      estimation: value.estimation,
      color: value.color || null,
    };
    this.loading.set(true);
    const call =
      this.data.storyId !== null
        ? this.api.createForStory(this.data.projectId, this.data.storyId, request)
        : this.api.createForSprint(this.data.projectId, this.data.sprintId, {
            ...request,
            type: this.data.type ?? 'URGENT',
          });
    call.subscribe({
      next: (task) => this.context.completeWith(task),
      error: (error: unknown) => {
        this.loading.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('board.create.failed'),
          })
          .subscribe();
      },
    });
  }

  private error(field: 'name' | 'description' | 'color'): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(
          this.transloco,
          this.form.controls[field].errors,
          field === 'color' ? 'validation.color' : undefined,
        )
      : null;
  }
}
