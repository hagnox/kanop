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
import { ReleaseApi } from '../../../core/planning/release-api';
import { Release } from '../../../model/planning';

export interface ReleaseDialogData {
  projectId: number;
  release: Release | null;
  suggestedStart: string | null;
}

type Field = 'name' | 'vision' | 'startDate' | 'endDate';

const DATE_CODES = ['INVALID_DATES', 'RELEASE_OVERLAP', 'SPRINTS_OUTSIDE_RELEASE'];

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
  selector: 'kn-release-dialog',
  styleUrl: './release-dialog.scss',
  templateUrl: './release-dialog.html',
})
export class ReleaseDialog {
  private readonly api = inject(ReleaseApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Release, ReleaseDialogData>>();
  private readonly data = this.context.data;
  protected readonly editing = this.data.release !== null;

  protected readonly form = new FormGroup({
    name: new FormControl(this.data.release?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    vision: new FormControl(this.data.release?.vision ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(5000)],
    }),
    startDate: new FormControl<TuiDay | null>(
      this.parse(this.data.release?.startDate ?? this.data.suggestedStart),
      Validators.required,
    ),
    endDate: new FormControl<TuiDay | null>(
      this.parse(this.data.release?.endDate) ?? this.defaultEnd(),
      Validators.required,
    ),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly serverCode = signal<string | null>(null);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly nameError = computed(() =>
    this.nameTaken() ? this.transloco.translate('errors.RELEASE_NAME_TAKEN') : this.error('name'),
  );
  protected readonly visionError = computed(() => this.error('vision'));
  protected readonly startError = computed(() => this.error('startDate'));
  protected readonly endError = computed(() => {
    this.values();
    const { startDate, endDate } = this.form.getRawValue();
    if (this.submitted() && startDate && endDate && !startDate.dayBefore(endDate)) {
      return this.transloco.translate('planning.validation.datesOrder');
    }
    const code = this.serverCode();
    return code ? errorMessage(this.transloco, code) : this.error('endDate');
  });

  protected clearServerErrors(): void {
    this.nameTaken.set(false);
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
    const { name, vision, startDate, endDate } = this.form.getRawValue();
    if (this.form.invalid || !startDate || !endDate || !startDate.dayBefore(endDate)) {
      return;
    }
    if (this.loading()) {
      return;
    }
    this.loading.set(true);
    const request = { name, vision, startDate: startDate.toJSON(), endDate: endDate.toJSON() };
    const { projectId, release } = this.data;
    const call = release
      ? this.api.update(projectId, release.id, request)
      : this.api.create(projectId, request);
    call.subscribe({
      next: (saved) => this.context.completeWith(saved),
      error: (error: unknown) => {
        this.loading.set(false);
        const { code } = apiError(error);
        if (code === 'RELEASE_NAME_TAKEN') {
          this.nameTaken.set(true);
        } else if (DATE_CODES.includes(code)) {
          this.serverCode.set(code);
        } else {
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('planning.releases.saveFailed'),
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
    return start ? start.append({ month: 3 }).append({ day: -1 }) : null;
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors)
      : null;
  }
}
