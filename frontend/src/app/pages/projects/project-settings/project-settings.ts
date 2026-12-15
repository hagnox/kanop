// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiDay } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCalendar,
  TuiDialogService,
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
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { Observable, startWith, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { appUrl } from '../../../core/app-url';
import { confirmAction } from '../../../core/confirm';
import { formatDate } from '../../../core/planning/format';
import { validationMessage } from '../../../core/form-error';
import { ProjectApi } from '../../../core/project/project-api';
import { ProjectContext } from '../../../core/project/project-context';
import { settingsPageLabel } from '../../../core/project/project-tabs';
import {
  PROJECT_TYPES,
  PlanningPokerType,
  Project,
  ProjectType,
  projectTypeOf,
} from '../../../model/project';
import { PageHeader } from '../../../shared/page-header/page-header';

type Field = 'name' | 'description' | 'startDate';

/** General settings of the project and its danger zone (archive, unarchive, delete). */
@Component({
  imports: [
    PageHeader,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCalendar,
    TuiCardLarge,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHeader,
    TuiInput,
    TuiInputDate,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiSwitch,
    TuiTextarea,
    TuiTitle,
  ],
  selector: 'kn-project-settings',
  styleUrl: './project-settings.scss',
  templateUrl: './project-settings.html',
})
export class ProjectSettings {
  private readonly api = inject(ProjectApi);
  private readonly router = inject(Router);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);
  protected readonly heading = computed(() => settingsPageLabel('general', this.context.type()));

  protected readonly pokerTypes: PlanningPokerType[] = ['FIBONACCI', 'INTEGER'];
  protected readonly projectTypes = PROJECT_TYPES;
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(5000)],
    }),
    startDate: new FormControl<TuiDay | null>(null, Validators.required),
    privateProject: new FormControl(false, { nonNullable: true }),
    planningPoker: new FormControl<PlanningPokerType>('FIBONACCI', { nonNullable: true }),
    type: new FormControl<ProjectType>('SCRUM', { nonNullable: true }),
  });
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly startDateError = computed(() => this.error('startDate'));

  protected readonly selectedType = computed(() => {
    this.values();
    return this.form.controls.type.value;
  });
  /** The same notice as the create dialog, plus what the change hides, before Save asks. */
  protected readonly typeChanged = computed(
    () => this.selectedType() !== projectTypeOf(this.context.project()),
  );

  protected readonly exportUrl = computed(() =>
    appUrl(`/api/v1/projects/${this.context.project()?.id}/export`),
  );
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly editable = this.context.canEdit;
  protected readonly canChangeVisibility = this.context.canChangeVisibility;
  protected readonly dangerZoneHint = computed(() => {
    if (!this.archived()) {
      return 'project.settings.dangerZoneHint';
    }
    return this.context.canUnarchive()
      ? 'project.settings.dangerZoneArchivedHint'
      : 'project.settings.dangerZoneDeleteHint';
  });

  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly startDateText = computed(() => {
    const startDate = this.context.project()?.startDate;
    return startDate ? formatDate(startDate, this.lang()) : '';
  });
  protected readonly typeLabel = computed(() => {
    this.translation();
    return (type: ProjectType): string => this.transloco.translate(`projects.type.${type}`);
  });
  protected readonly pokerLabel = computed(() => {
    this.translation();
    return (type: PlanningPokerType): string => this.transloco.translate(`projects.poker.${type}`);
  });

  constructor() {
    // A project changed elsewhere never overwrites edits not saved yet (the save wins).
    effect(() => {
      const project = this.context.project();
      if (project && !untracked(() => this.form.dirty)) {
        untracked(() => this.resetForm(project));
      }
    });
  }

  private resetForm(project: Project): void {
    this.form.reset({
      name: project.name,
      description: project.description ?? '',
      startDate: project.startDate ? TuiDay.jsonParse(project.startDate) : null,
      privateProject: project.privateProject,
      planningPoker: project.planningPoker,
      type: projectTypeOf(project),
    });
    this.submitted.set(false);
  }

  protected save(): void {
    const project = this.context.project();
    this.submitted.set(true);
    if (!project || !this.editable() || this.form.invalid || this.loading()) {
      return;
    }
    const { name, description, startDate, privateProject, planningPoker, type } =
      this.form.getRawValue();
    const update = this.api.update(project.id, {
      name,
      description,
      startDate: startDate!.toJSON(),
      privateProject,
      planningPoker,
      type,
    });
    if (type === projectTypeOf(project)) {
      this.run(update, 'project.settings.saved');
      return;
    }
    const label = this.transloco.translate(`projects.type.${type}`);
    confirmAction(
      this.dialogs,
      this.transloco,
      'project.settings.typeChangeTitle',
      'project.settings.typeChangeConfirm',
      {
        type: label,
        hidden: this.transloco.translate(`project.settings.typeChangeHidden.${type}`),
      },
      'project.settings.typeChange',
    )
      .pipe(switchMap(() => update))
      .subscribe(this.observer('project.settings.saved'));
  }

  protected archive(): void {
    const project = this.context.project();
    if (project) {
      confirmAction(
        this.dialogs,
        this.transloco,
        'project.settings.archiveTitle',
        'project.settings.archiveConfirm',
        { name: project.pkey },
        'project.settings.archive',
        'primary-destructive',
      )
        .pipe(switchMap(() => this.api.archive(project.id)))
        .subscribe(this.observer('project.settings.archived'));
    }
  }

  protected unarchive(): void {
    const project = this.context.project();
    if (project) {
      this.run(this.api.unarchive(project.id), 'project.settings.unarchived');
    }
  }

  protected remove(): void {
    const project = this.context.project();
    if (!project) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'project.settings.deleteTitle',
      'project.settings.deleteConfirm',
      { name: project.pkey },
      'project.settings.delete',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.delete(project.id)))
      .subscribe({
        next: () => {
          this.context.clear();
          void this.router.navigate(['/projects']);
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  private run(request: Observable<Project>, successKey: string): void {
    this.loading.set(true);
    request.subscribe(this.observer(successKey));
  }

  private observer(successKey: string) {
    return {
      next: (project: Project) => {
        this.loading.set(false);
        this.resetForm(project);
        this.context.set(project);
        this.notifications
          .open(this.transloco.translate(successKey), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => this.fail(error),
    };
  }

  private fail(error: unknown): void {
    this.loading.set(false);
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls[name].errors)
      : null;
  }
}
