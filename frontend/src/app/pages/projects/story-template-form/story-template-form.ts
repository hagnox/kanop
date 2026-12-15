// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiHint,
  TuiNotificationService,
  TuiNumberFormat,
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
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { StoryTemplateApi } from '../../../core/backlog/story-template-api';
import { DiscardGuard } from '../../../core/discard-guard';
import { moveControl } from '../../../core/form-array';
import { validationMessage } from '../../../core/form-error';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { STORY_TYPES, StoryType } from '../../../model/backlog';
import {
  MAX_TEMPLATE_TASKS,
  StoryTemplate,
  StoryTemplateRequest,
  StoryTemplateTask,
} from '../../../model/story-template';
import { ScmRepository, ScmType } from '../../../model/scm';
import { DropList } from '../../../shared/drop-list/drop-list';
import { RepositoryOption } from '../../../shared/repository-option/repository-option';
import { HintWhileClosed } from '../../../shared/hint-while-closed/hint-while-closed';
import { ColorPicker, optionalColorControl } from '../../../shared/color-picker/color-picker';

type TaskRow = FormGroup<{
  name: FormControl<string>;
  estimation: FormControl<number | null>;
  color: FormControl<string>;
  description: FormControl<string>;
  repositoryId: FormControl<number | null>;
}>;

function taskRow(task?: StoryTemplateTask): TaskRow {
  return new FormGroup({
    name: new FormControl(task?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    estimation: new FormControl<number | null>(task?.estimation ?? null, [Validators.min(0)]),
    color: optionalColorControl(task?.color ?? ''),
    description: new FormControl(task?.description ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    repositoryId: new FormControl<number | null>(task?.repositoryId ?? null),
  });
}

/**
 * The request of a template form: trimmed texts, empty optional texts as null, tasks in order,
 * no task colour as null (the server applies the task default), no story colour as an empty string.
 */
export function templateRequest(value: {
  name: string;
  description: string;
  storyType: StoryType | null;
  color: string;
  tasks: {
    name: string;
    estimation: number | null;
    color: string;
    description: string;
    repositoryId: number | null;
  }[];
}): StoryTemplateRequest {
  return {
    name: value.name.trim(),
    description: value.description.trim() || null,
    storyType: value.storyType,
    color: value.color,
    tasks: value.tasks.map((task) => ({
      name: task.name.trim(),
      description: task.description.trim() || null,
      estimation: task.estimation,
      color: task.color || null,
      repositoryId: task.repositoryId,
    })),
  };
}

/**
 * Editor of one story template: story defaults and the ordered task list (drag by the grip or
 * move with the up / down buttons). Saving sends the whole list; the server renumbers it.
 */
@Component({
  imports: [
    ColorPicker,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    DropList,
    HintWhileClosed,
    ReactiveFormsModule,
    RepositoryOption,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiNumberFormat,
    TuiSelect,
    TuiTextarea,
  ],
  selector: 'kn-story-template-form',
  styleUrl: './story-template-form.scss',
  templateUrl: './story-template-form.html',
})
export class StoryTemplateForm {
  private readonly api = inject(StoryTemplateApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  /** Null for a new template. */
  readonly template = input<StoryTemplate | null>(null);
  /** Repositories linked to the project; a task may name the one its branch goes to. */
  readonly repositories = input<ScmRepository[]>([]);
  readonly saved = output<StoryTemplate>();
  readonly cancelled = output<void>();

  protected readonly types = STORY_TYPES;
  protected readonly numberFormat = injectNumberFormat();
  protected readonly maxTasks = MAX_TEMPLATE_TASKS;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly announcement = signal('');
  /** Rows whose description is unfolded; a row with a description starts unfolded. */
  protected readonly unfolded = signal<ReadonlySet<TaskRow>>(new Set());
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    storyType: new FormControl<StoryType | null>(null),
    color: optionalColorControl(),
    tasks: new FormArray<TaskRow>([]),
  });
  protected readonly tasks = this.form.controls.tasks;
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly repositoryIds = computed(() => this.repositories().map(({ id }) => id));
  protected readonly repositoryById = computed(
    () => new Map(this.repositories().map((repository) => [repository.id, repository])),
  );
  protected readonly repositoryLabel = computed(() => {
    const byId = this.repositoryById();
    return (id: number): string => byId.get(id)?.fullPath ?? '';
  });

  protected repositoryPath(id: number): string {
    return this.repositoryLabel()(id);
  }

  /** Full path of the chosen repository, hinted when the field cuts it. */
  protected repositoryHint(id: number | null): string {
    return id === null ? '' : this.repositoryPath(id);
  }

  protected repositoryType(id: number): ScmType | null {
    return this.repositoryById().get(id)?.type ?? null;
  }
  protected readonly typeLabel = computed(() => {
    this.translation();
    return (type: StoryType): string => this.transloco.translate(`backlog.type.${type}`);
  });
  protected readonly nameError = computed(() => {
    this.values();
    if (this.nameTaken()) {
      return this.transloco.translate('errors.STORY_TEMPLATE_NAME_TAKEN');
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

  constructor() {
    effect(() => this.reset(this.template()));
  }

  protected taskError(row: TaskRow, field: 'name' | 'description'): string | null {
    this.values();
    return this.submitted() ? validationMessage(this.transloco, row.controls[field].errors) : null;
  }

  protected toggleDescription(row: TaskRow): void {
    this.unfolded.update((rows) => {
      const next = new Set(rows);
      if (!next.delete(row)) {
        next.add(row);
      }
      return next;
    });
  }

  /** Cancel asks before throwing away edits or a reorder, as the story panel does. */
  protected cancel(): void {
    const guard = new DiscardGuard(this.dialogs, this.transloco);
    guard.watch(() => this.form.dirty);
    guard.subscribe((discard) => {
      if (discard) {
        this.cancelled.emit();
      }
    });
  }

  protected addTask(): void {
    if (this.tasks.length < MAX_TEMPLATE_TASKS) {
      this.tasks.push(taskRow());
      this.form.markAsDirty();
    }
  }

  protected removeTask(index: number): void {
    this.tasks.removeAt(index);
    this.form.markAsDirty();
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  /** Keyboard alternative to the drag: up / down by one row, announced. */
  protected move(from: number, to: number): void {
    const row = this.tasks.at(from);
    if (!moveControl(this.tasks, from, to)) {
      return;
    }
    this.announcement.set(
      this.transloco.translate('settings.templates.taskMoved', {
        name: row.controls.name.value || '#' + (from + 1),
        position: to + 1,
        total: this.tasks.length,
      }),
    );
  }

  protected clearNameTaken(): void {
    this.nameTaken.set(false);
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) {
      const invalid = this.tasks.controls.filter((row) => row.controls.description.invalid);
      this.unfolded.update((rows) => new Set([...rows, ...invalid]));
      return;
    }
    const request = templateRequest(this.form.getRawValue());
    const template = this.template();
    const call: Observable<StoryTemplate> = template
      ? this.api.update(this.projectId(), template.id, request)
      : this.api.create(this.projectId(), request);
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.notifications
          .open(this.transloco.translate('settings.templates.saved'), { appearance: 'positive' })
          .subscribe();
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code } = apiError(error);
        if (code === 'STORY_TEMPLATE_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.notifications
          .open(errorMessage(this.transloco, code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private reset(template: StoryTemplate | null): void {
    this.tasks.clear({ emitEvent: false });
    for (const task of template?.tasks ?? []) {
      this.tasks.push(taskRow(task), { emitEvent: false });
    }
    this.form.reset({
      name: template?.name ?? '',
      description: template?.description ?? '',
      storyType: template?.storyType ?? null,
      color: template?.color ?? '',
      tasks: (template?.tasks ?? []).map((task) => ({
        name: task.name,
        estimation: task.estimation,
        color: task.color ?? '',
        description: task.description ?? '',
        repositoryId: task.repositoryId,
      })),
    });
    this.unfolded.set(
      new Set(this.tasks.controls.filter((row) => row.controls.description.value !== '')),
    );
    this.submitted.set(false);
    this.nameTaken.set(false);
  }
}
