// SPDX-License-Identifier: AGPL-3.0-only
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDropdown,
  TuiError,
  type TuiFilterByInputOptions,
  TuiFilterByInputPipe,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiComboBox,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSkeleton,
  TuiSwitch,
} from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { validationMessage } from '../../../core/form-error';
import { ProjectContext } from '../../../core/project/project-context';
import { ProjectPreferencesApi } from '../../../core/project/project-preferences-api';
import { settingsPageLabel } from '../../../core/project/project-tabs';
import { DEFAULT_SPRINT_DURATION_DAYS } from '../../../model/planning';
import { ProjectPreferences as Preferences } from '../../../model/project';
import { PageHeader } from '../../../shared/page-header/page-header';

// "new york" finds America/New_York: case, spaces and underscores do not matter.
const searchable = (text: string): string => text.toLowerCase().replace(/[\s_]+/g, ' ');

/** Project settings > Preferences: rules of the tasks, stories and sprints, read by every member. */
@Component({
  imports: [
    NgTemplateOutlet,
    PageHeader,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiChevron,
    TuiComboBox,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiFilterByInputPipe,
    TuiForm,
    TuiInputNumber,
    TuiLabel,
    TuiNotification,
    TuiSkeleton,
    TuiSwitch,
    TuiTitle,
  ],
  selector: 'kn-project-preferences',
  styleUrl: './project-preferences.scss',
  templateUrl: './project-preferences.html',
})
export class ProjectPreferences {
  private readonly api = inject(ProjectPreferencesApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);
  protected readonly heading = computed(() =>
    settingsPageLabel('preferences', this.context.type()),
  );
  protected readonly editable = this.context.canManagePreferences;
  protected readonly timeZones = Intl.supportedValuesOf('timeZone');

  protected readonly form = new FormGroup({
    noEstimation: new FormControl(false, { nonNullable: true }),
    autoDoneStory: new FormControl(true, { nonNullable: true }),
    assignOnCreateTask: new FormControl(false, { nonNullable: true }),
    assignOnBeginTask: new FormControl(true, { nonNullable: true }),
    displayUrgentTasks: new FormControl(true, { nonNullable: true }),
    displayRecurrentTasks: new FormControl(true, { nonNullable: true }),
    urgentTaskLimit: new FormControl<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.max(100),
    ]),
    sprintDurationDays: new FormControl<number | null>(DEFAULT_SPRINT_DURATION_DAYS, [
      Validators.required,
      Validators.min(1),
      Validators.max(60),
    ]),
    timeZone: new FormControl<string | null>(null),
  });
  protected readonly preferences = signal<Preferences | null>(null);
  protected readonly loading = signal(true);
  protected readonly failure = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly zoneFilter: TuiFilterByInputOptions<string>['filter'] = (items, query) =>
    items.filter((zone) => searchable(zone).includes(searchable(query)));
  protected readonly serverZone = computed(() => this.preferences()?.effectiveTimeZone ?? '');

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  /** Legacy: the limit sits under the urgent row switch and only while the row is shown. */
  protected readonly showsUrgentRow = computed(() => {
    this.values();
    return this.form.controls.displayUrgentTasks.value;
  });
  protected readonly limitError = computed(() => this.error('urgentTaskLimit'));
  protected readonly durationError = computed(() => this.error('sprintDurationDays'));

  constructor() {
    effect(() => {
      const id = this.context.project()?.id;
      if (id !== undefined) {
        untracked(() => this.load(id));
      }
    });
    effect(() => {
      if (this.editable()) {
        this.form.enable({ emitEvent: false });
      } else {
        this.form.disable({ emitEvent: false });
      }
    });
  }

  protected retry(): void {
    const id = this.context.project()?.id;
    if (id !== undefined) {
      this.load(id);
    }
  }

  private error(name: 'urgentTaskLimit' | 'sprintDurationDays'): string | null {
    this.values();
    const control = this.form.controls[name];
    return control.touched || control.dirty
      ? validationMessage(this.transloco, control.errors)
      : null;
  }

  private load(projectId: number): void {
    this.loading.set(true);
    this.failure.set(null);
    this.api.get(projectId).subscribe({
      next: (preferences) => {
        this.loading.set(false);
        this.show(preferences);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failure.set(errorMessage(this.transloco, apiError(error).code));
      },
    });
  }

  private show(preferences: Preferences): void {
    this.preferences.set(preferences);
    const { effectiveTimeZone: _, ...values } = preferences;
    this.form.reset(values);
  }

  protected save(): void {
    const project = this.context.project();
    if (!project || !this.editable() || this.form.invalid || this.saving()) {
      return;
    }
    const { timeZone, urgentTaskLimit, sprintDurationDays, ...switches } = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .update(project.id, {
        ...switches,
        urgentTaskLimit: urgentTaskLimit ?? undefined,
        sprintDurationDays: sprintDurationDays ?? undefined,
        timeZone: timeZone ?? '',
      })
      .subscribe({
        next: (preferences) => {
          this.saving.set(false);
          this.show(preferences);
          this.notifications
            .open(this.transloco.translate('project.preferences.saved'), {
              appearance: 'positive',
            })
            .subscribe();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe();
        },
      });
  }
}
