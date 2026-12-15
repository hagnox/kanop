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
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputDate,
  TuiSelect,
  TuiSwitch,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { finalize, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { guardDiscard } from '../../../core/discard-guard';
import { validationMessage } from '../../../core/form-error';
import { ProjectApi } from '../../../core/project/project-api';
import { SampleProject } from '../../../core/project/sample-project';
import { TeamChoice, injectTeamChoices } from '../../../core/team/team-choices';
import {
  PROJECT_KEY_PATTERN,
  PROJECT_TYPES,
  PlanningPokerType,
  Project,
  ProjectType,
} from '../../../model/project';

type Field = 'pkey' | 'name' | 'description' | 'startDate';

@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiCalendar,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputDate,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiSwitch,
    TuiTextarea,
    TuiTitle,
  ],
  selector: 'kn-project-create-dialog',
  templateUrl: './project-create-dialog.html',
})
export class ProjectCreateDialog {
  private readonly api = inject(ProjectApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Project>>();
  private readonly sample = inject(SampleProject);

  protected readonly pokerTypes: PlanningPokerType[] = ['FIBONACCI', 'INTEGER'];
  protected readonly projectTypes = PROJECT_TYPES;
  protected readonly form = new FormGroup({
    pkey: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(10),
        Validators.pattern(PROJECT_KEY_PATTERN),
      ],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(5000)],
    }),
    startDate: new FormControl<TuiDay | null>(TuiDay.currentLocal(), Validators.required),
    privateProject: new FormControl(true, { nonNullable: true }),
    planningPoker: new FormControl<PlanningPokerType>('FIBONACCI', { nonNullable: true }),
    type: new FormControl<ProjectType>('SCRUM', { nonNullable: true }),
    team: new FormControl<TeamChoice>('new', { nonNullable: true }),
  });
  protected readonly loading = signal(false);
  protected readonly creatingSample = signal(false);
  protected readonly submitted = signal(false);
  protected readonly keyTaken = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly pkeyError = computed(() =>
    this.keyTaken() ? this.transloco.translate('errors.PROJECT_KEY_TAKEN') : this.error('pkey'),
  );
  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly startDateError = computed(() => this.error('startDate'));

  protected readonly typeLabel = (type: ProjectType): string =>
    this.transloco.translate(`projects.type.${type}`);
  protected readonly selectedType = computed(() => {
    this.values();
    return this.form.controls.type.value;
  });

  private readonly teams = injectTeamChoices();
  protected readonly teamChoices = this.teams.choices;
  protected readonly teamLabel = this.teams.label;
  protected readonly selectedTeam = computed(() => {
    this.values();
    return this.teams.team(this.form.controls.team.value);
  });

  protected readonly pokerLabel = (type: PlanningPokerType): string =>
    this.transloco.translate(`projects.poker.${type}`);

  protected uppercaseKey(): void {
    const control = this.form.controls.pkey;
    this.keyTaken.set(false);
    const upper = control.value.toUpperCase();
    if (upper !== control.value) {
      control.setValue(upper);
    }
  }

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
  }

  protected createSample(): void {
    this.creatingSample.set(true);
    this.sample
      .create()
      .pipe(finalize(() => this.creatingSample.set(false)))
      .subscribe((project) => this.context.completeWith(project));
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.loading() || this.creatingSample()) {
      return;
    }
    const { pkey, name, description, startDate, privateProject, planningPoker, type, team } =
      this.form.getRawValue();
    this.loading.set(true);
    this.api
      .create({
        pkey,
        name,
        description,
        startDate: startDate!.toJSON(),
        privateProject,
        planningPoker,
        type,
        ...(team === 'new' ? {} : { teamId: team }),
      })
      .subscribe({
        next: (project) => this.context.completeWith(project),
        error: (error: unknown) => {
          this.loading.set(false);
          const { code } = apiError(error);
          if (code === 'PROJECT_KEY_TAKEN') {
            this.keyTaken.set(true);
            return;
          }
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('projects.create.failed'),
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
