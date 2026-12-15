// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  type TuiDialogContext,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiDialogService,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSelect,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { PolymorpheusComponent, injectContext } from '@taiga-ui/polymorpheus';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { discardGuardOptions, guardDiscard } from '../../../core/discard-guard';
import { StoryApi } from '../../../core/backlog/story-api';
import { StoryTemplateApi } from '../../../core/backlog/story-template-api';
import { pluralKey } from '../../../core/i18n/plural';
import { StoryTemplate } from '../../../model/story-template';
import { validationMessage } from '../../../core/form-error';
import { Feature, STORY_TYPES, Story, StoryType } from '../../../model/backlog';
import { ActorField, focusAtEnd } from '../../../shared/actor-field/actor-field';
import { ColorPicker, optionalColorControl } from '../../../shared/color-picker/color-picker';

export interface StoryCreateData {
  projectId: number;
  pkey: string;
  features: Feature[];
  stories: Story[];
}

/** Task names listed in the template preview; the rest is counted. */
const PREVIEW_TASKS = 3;

/** Opens the dialog; emits the created story. */
export function openStoryCreateDialog(
  dialogs: TuiDialogService,
  transloco: TranslocoService,
  data: StoryCreateData,
): Observable<Story> {
  return dialogs.open<Story>(new PolymorpheusComponent(StoryCreateDialog), {
    ...discardGuardOptions(dialogs, transloco),
    label: transloco.translate('backlog.create.title'),
    size: 'm',
    data,
  });
}

@Component({
  imports: [
    ActorField,
    ColorPicker,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiNotification,
    TuiSelect,
    TuiTextarea,
  ],
  selector: 'kn-story-create-dialog',
  styleUrl: './story-create-dialog.scss',
  templateUrl: './story-create-dialog.html',
})
export class StoryCreateDialog {
  private readonly api = inject(StoryApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = injectContext<TuiDialogContext<Story, StoryCreateData>>();
  protected readonly focusAtEnd = focusAtEnd;
  protected readonly data = this.context.data;

  protected readonly types = STORY_TYPES;
  protected readonly featureIds = this.data.features.map((feature) => feature.id);
  protected readonly dependsIds = this.data.stories.map((story) => story.id);
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    type: new FormControl<StoryType>('USER_STORY', { nonNullable: true }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    featureId: new FormControl<number | null>(null),
    dependsOnId: new FormControl<number | null>(null),
    businessValue: new FormControl<number | null>(0, [Validators.min(0)]),
    templateId: new FormControl<number | null>(null),
    color: optionalColorControl(),
    actorIds: new FormControl<number[]>([], { nonNullable: true }),
  });
  protected readonly templates = signal<StoryTemplate[]>([]);
  protected readonly templateIds = computed(() => this.templates().map((template) => template.id));
  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.STORY_NAME_TAKEN');
    }
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.name.errors)
      : null;
  });
  protected readonly colorError = computed(() => {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.color.errors, 'validation.color')
      : null;
  });
  protected readonly descriptionError = computed(() => {
    this.values();
    return this.submitted()
      ? validationMessage(this.transloco, this.form.controls.description.errors)
      : null;
  });

  protected readonly typeLabel = (type: StoryType): string =>
    this.transloco.translate(`backlog.type.${type}`);
  protected readonly featureLabel = (id: number): string =>
    this.data.features.find((feature) => feature.id === id)?.name ?? `#${id}`;
  protected readonly dependsLabel = (id: number): string => {
    const story = this.data.stories.find((candidate) => candidate.id === id);
    return story ? `${this.data.pkey}-${story.uid} ${story.name}` : `#${id}`;
  };

  protected readonly templateLabel = (id: number): string => {
    const template = this.templates().find((candidate) => candidate.id === id);
    return template
      ? this.transloco.translate('details.tasks.templateOption', {
          name: template.name,
          count: template.tasks.length,
        })
      : `#${id}`;
  };
  /** What the backend will add: "Creates 2 tasks: Code, Review." (first names only above that). */
  protected readonly templateTasks = computed(() => {
    this.values();
    const id = this.form.controls.templateId.value;
    const tasks = this.templates().find((template) => template.id === id)?.tasks ?? [];
    if (tasks.length === 0) {
      return null;
    }
    const names = tasks.slice(0, PREVIEW_TASKS).map((task) => task.name);
    return tasks.length > PREVIEW_TASKS
      ? this.transloco.translate('backlog.create.templateTasksMore', {
          count: tasks.length,
          names: names.join(', '),
          more: tasks.length - PREVIEW_TASKS,
        })
      : this.transloco.translate(
          pluralKey(this.transloco, 'backlog.create.templateTasks', tasks.length),
          { count: tasks.length, names: names.join(', ') },
        );
  });

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  constructor() {
    guardDiscard(this.context, () => this.form.dirty);
    inject(StoryTemplateApi)
      .list(this.data.projectId)
      .subscribe({
        next: (templates) => this.templates.set(templates),
        error: () => this.templates.set([]),
      });
    this.form.controls.templateId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.applyTemplate(id));
  }

  /** The template's story type, and its description and colour when none is given yet (as the backend). */
  private applyTemplate(id: number | null): void {
    const template = this.templates().find((candidate) => candidate.id === id);
    if (!template) {
      return;
    }
    if (template.storyType) {
      this.form.controls.type.setValue(template.storyType);
    }
    if (template.description && !this.form.controls.description.value.trim()) {
      this.form.controls.description.setValue(template.description);
    }
    if (template.color && !this.form.controls.color.value) {
      this.form.controls.color.setValue(template.color);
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
    const value = this.form.getRawValue();
    this.loading.set(true);
    this.api
      .create(this.data.projectId, {
        name: value.name,
        type: value.type,
        description: value.description,
        notes: '',
        featureId: value.featureId,
        dependsOnId: value.dependsOnId,
        businessValue: value.businessValue ?? 0,
        origin: null,
        affectVersion: null,
        templateId: value.templateId,
        color: value.color,
        actorIds: value.actorIds,
      })
      .subscribe({
        next: (story) => this.context.completeWith(story),
        error: (error: unknown) => {
          this.loading.set(false);
          const { code } = apiError(error);
          if (code === 'STORY_NAME_TAKEN') {
            this.nameTaken.set(true);
            return;
          }
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('backlog.create.failed'),
            })
            .subscribe();
        },
      });
  }
}
