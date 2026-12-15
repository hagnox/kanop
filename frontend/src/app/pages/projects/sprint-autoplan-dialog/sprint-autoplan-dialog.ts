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
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { Story } from '../../../model/backlog';

export interface SprintAutoplanData {
  /** Plans with the velocity entered: a sprint or a whole release. */
  plan: (plannedVelocity: number) => Observable<Story[]>;
  /** Pre-filled planned velocity (velocity of the last done sprint), null when none. */
  velocity: number | null;
  /** Name of the sprint the pre-filled velocity comes from, null with no velocity. */
  velocitySprint: string | null;
  /** Explains what gets planned; the sprint text by default. */
  hint?: string;
  /** Title of the error toast; the sprint text by default. */
  failed?: string;
}

/** Bounds of the backend `AutoPlanRequest.plannedVelocity`. */
export const MAX_PLANNED_VELOCITY = 99999;

/** Legacy "Auto planning": asks the planned velocity, the backend fills a sprint or a release by rank. */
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
  selector: 'kn-sprint-autoplan-dialog',
  styleUrl: './sprint-autoplan-dialog.scss',
  templateUrl: './sprint-autoplan-dialog.html',
})
export class SprintAutoplanDialog {
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Story[], SprintAutoplanData>>();
  private readonly data = this.context.data;

  protected readonly max = MAX_PLANNED_VELOCITY;
  protected readonly hint = this.data.hint ?? 'planning.autoPlan.hint';
  protected readonly hasPreviousVelocity = this.data.velocity !== null;
  private readonly numberFormat = injectNumberFormat();
  protected readonly previousVelocity = computed(() =>
    this.data.velocity === null ? '' : this.numberFormat().format(this.data.velocity),
  );
  protected readonly velocitySprint = this.data.velocitySprint ?? '';
  protected readonly form = new FormGroup({
    plannedVelocity: new FormControl<number | null>(this.data.velocity, [
      Validators.required,
      Validators.min(0),
      Validators.max(MAX_PLANNED_VELOCITY),
    ]),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly velocityError = computed(() => {
    this.values();
    return this.submitted() && this.form.invalid
      ? this.transloco.translate('planning.autoPlan.invalid')
      : null;
  });

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    const velocity = this.form.controls.plannedVelocity.value;
    if (this.form.invalid || velocity === null || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.data.plan(velocity).subscribe({
      next: (stories) => this.context.completeWith(stories),
      error: (error: unknown) => {
        this.loading.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate(this.data.failed ?? 'planning.autoPlan.failed'),
          })
          .subscribe();
      },
    });
  }
}
