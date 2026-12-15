// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus, TuiDay } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCalendar,
  type TuiDialogContext,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputDate, TuiTextarea } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { SprintApi } from '../../../core/planning/sprint-api';
import { Release, Sprint } from '../../../model/planning';

export interface SprintDialogData {
  projectId: number;
  release: Release;
  sprint: Sprint | null;
  suggestedStart: string | null;
}

type Field = 'goal' | 'startDate' | 'deliveredVersion' | 'retrospective' | 'doneDefinition';

const DATE_CODES = [
  'INVALID_DATES',
  'SPRINT_OVERLAP',
  'SPRINT_OUTSIDE_RELEASE',
  'SPRINT_DATES_LOCKED',
];

@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiCalendar,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputDate,
    TuiLabel,
    TuiTextarea,
  ],
  selector: 'kn-sprint-dialog',
  styleUrl: './sprint-dialog.scss',
  templateUrl: './sprint-dialog.html',
})
export class SprintDialog {
  private readonly api = inject(SprintApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Sprint, SprintDialogData>>();
  private readonly data = this.context.data;
  protected readonly editing = this.data.sprint !== null;
  private readonly state = this.data.sprint?.state ?? 'WAIT';
  protected readonly datesLocked = this.state === 'DONE';
  protected readonly startLocked = this.state !== 'WAIT';

  protected readonly min = TuiDay.jsonParse(this.data.release.startDate);
  protected readonly max = TuiDay.jsonParse(this.data.release.endDate);

  protected readonly form = new FormGroup({
    goal: new FormControl(this.data.sprint?.goal ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    startDate: new FormControl<TuiDay | null>(
      this.parse(this.data.sprint?.startDate ?? this.data.suggestedStart),
      Validators.required,
    ),
    endDate: new FormControl<TuiDay | null>(
      this.parse(this.data.sprint?.endDate) ?? this.defaultEnd(),
      Validators.required,
    ),
    deliveredVersion: new FormControl(this.data.sprint?.deliveredVersion ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(100)],
    }),
    retrospective: new FormControl(this.data.sprint?.retrospective ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(10000)],
    }),
    doneDefinition: new FormControl(this.data.sprint?.doneDefinition ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(5000)],
    }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverCode = signal<string | null>(null);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly goalError = computed(() => this.error('goal'));
  protected readonly startError = computed(() => this.error('startDate'));
  protected readonly versionError = computed(() => this.error('deliveredVersion'));
  protected readonly retrospectiveError = computed(() => this.error('retrospective'));
  protected readonly doneDefinitionError = computed(() => this.error('doneDefinition'));
  protected readonly endError = computed(() => {
    this.values();
    const { startDate, endDate } = this.form.getRawValue();
    if (this.submitted() && startDate && endDate && endDate.dayBefore(startDate)) {
      return this.transloco.translate('planning.validation.sprintDatesOrder');
    }
    const code = this.serverCode();
    if (code) {
      return errorMessage(this.transloco, code);
    }
    return this.submitted() && this.form.controls.endDate.errors
      ? validationMessage(this.transloco, this.form.controls.endDate.errors)
      : null;
  });

  protected clearServerError(): void {
    this.serverCode.set(null);
  }

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    const raw = this.form.getRawValue();
    const { startDate, endDate } = raw;
    if (this.form.invalid || !startDate || !endDate || endDate.dayBefore(startDate)) {
      return;
    }
    if (this.loading()) {
      return;
    }
    this.loading.set(true);
    const request = {
      goal: raw.goal,
      startDate: startDate.toJSON(),
      endDate: endDate.toJSON(),
      deliveredVersion: raw.deliveredVersion,
      retrospective: raw.retrospective,
      doneDefinition: raw.doneDefinition,
    };
    const { projectId, release, sprint } = this.data;
    const call = sprint
      ? this.api.update(projectId, sprint.id, request)
      : this.api.create(projectId, release.id, request);
    call.subscribe({
      next: (saved) => this.context.completeWith(saved),
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (DATE_CODES.includes(code)) {
          this.serverCode.set(code);
        } else {
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('planning.sprints.saveFailed'),
            })
            .subscribe();
        }
      },
    });
  }

  private parse(value: string | null | undefined): TuiDay | null {
    return value ? TuiDay.jsonParse(value) : null;
  }

  private defaultEnd(): TuiDay | null {
    const start = this.parse(this.data.suggestedStart);
    if (!start) {
      return null;
    }
    const end = start.append({ day: 13 });
    return end.dayAfter(this.max) ? this.max : end;
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors)
      : null;
  }
}
