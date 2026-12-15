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
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputNumber } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { SprintApi } from '../../../core/planning/sprint-api';
import { ProjectPreferencesApi } from '../../../core/project/project-preferences-api';
import { DEFAULT_SPRINT_DURATION_DAYS, Sprint } from '../../../model/planning';

export interface SprintGenerateData {
  projectId: number;
  releaseId: number;
}

@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInputNumber,
    TuiLabel,
  ],
  selector: 'kn-sprint-generate-dialog',
  styleUrl: './sprint-generate-dialog.scss',
  templateUrl: './sprint-generate-dialog.html',
})
export class SprintGenerateDialog {
  private readonly api = inject(SprintApi);
  private readonly preferencesApi = inject(ProjectPreferencesApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Sprint[], SprintGenerateData>>();
  private readonly data = this.context.data;

  protected readonly form = new FormGroup({
    durationDays: new FormControl<number | null>(DEFAULT_SPRINT_DURATION_DAYS, [
      Validators.required,
      Validators.min(1),
      Validators.max(60),
    ]),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly durationError = computed(() => {
    this.values();
    return this.submitted() && this.form.invalid
      ? this.transloco.translate('planning.validation.duration')
      : null;
  });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    // The project's sprint length, unless the user already typed one.
    this.preferencesApi.get(this.data.projectId).subscribe({
      next: ({ sprintDurationDays }) => {
        if (!this.form.dirty) {
          this.form.reset({ durationDays: sprintDurationDays });
        }
      },
      error: () => undefined,
    });
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    const days = this.form.controls.durationDays.value;
    if (this.form.invalid || days === null || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.api.generate(this.data.projectId, this.data.releaseId, days).subscribe({
      next: (sprints) => this.context.completeWith(sprints),
      error: (error: unknown) => {
        this.loading.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('planning.sprints.generateFailed'),
          })
          .subscribe();
      },
    });
  }
}
