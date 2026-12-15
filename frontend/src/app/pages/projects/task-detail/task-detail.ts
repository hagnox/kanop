// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
  linkedSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
  TuiNumberFormat,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiButtonLoading,
  TuiInputNumber,
  TuiSkeleton,
  TuiTabs,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiBlockStatus, TuiForm } from '@taiga-ui/layout';
import { EMPTY, catchError, finalize, Observable, of, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { TaskApi } from '../../../core/board/task-api';
import { TaskCommands, TaskOutcome } from '../../../core/board/task-commands';
import { TaskScope } from '../../../core/board/task-rules';
import { confirmAction } from '../../../core/confirm';
import { escapeClosesPanel } from '../../../core/details/escape-closes-panel';
import { returnFocusOnClose } from '../../../core/details/return-focus';
import { closeWhenSettled } from '../../../core/details/close-when-settled';
import { followItem } from '../../../core/events/live-item';
import { restoreFocus } from '../../../core/focus';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { validationMessage } from '../../../core/form-error';
import { ProjectContext } from '../../../core/project/project-context';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmRepository } from '../../../model/scm';
import { Story } from '../../../model/backlog';
import { TASK_STATES, Task } from '../../../model/task';
import { userName } from '../../../model/user';
import { Attachments } from '../../../shared/attachments/attachments';
import { CommentThread } from '../../../shared/comment-thread/comment-thread';
import { DetailsPanel } from '../../../shared/details-panel/details-panel';
import { TagField } from '../../../shared/tag-field/tag-field';
import { DevLinks } from '../../../shared/dev-links/dev-links';
import { TabCount } from '../../../shared/tab-count/tab-count';
import { DetailsTab } from '../../../shared/details-tab/details-tab';
import { DocBacklinks } from '../../../shared/doc-backlinks/doc-backlinks';
import { ItemHistory } from '../../../shared/item-history/item-history';
import { RemoteChangeNotice } from '../../../shared/remote-change-notice/remote-change-notice';
import { WorkflowBar, WorkflowStep } from '../../../shared/workflow-bar/workflow-bar';

/** Task details tabs, in legacy order. */
export const TASK_TABS = [
  'details',
  'comments',
  'attachments',
  'history',
  'development',
  'docs',
] as const;
export type TaskTab = (typeof TASK_TABS)[number];

const TASK_STEPS: readonly WorkflowStep[] = TASK_STATES.map((state) => ({
  state,
  labelKey: `board.state.${state}`,
}));
import { ColorPicker, optionalColorControl } from '../../../shared/color-picker/color-picker';
import { COLOR_NAMES } from '../../../core/color/color-palette';
import { ownColor } from '../../../core/color/own-color';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';

type Field = 'name' | 'description' | 'notes' | 'color';

/** The task fields of the details form, as the form holds them. */
function taskFormValue(task: Task) {
  return {
    name: task.name,
    description: task.description ?? '',
    notes: task.notes ?? '',
    color: task.color ?? '',
    tags: task.tags ?? [],
  };
}

@Component({
  imports: [
    Attachments,
    ColorPicker,
    CommentThread,
    DetailsPanel,
    DetailsTab,
    DevLinks,
    DocBacklinks,
    ItemHistory,
    RemoteChangeNotice,
    TagField,
    WorkflowBar,
    FormsModule,
    ReactiveFormsModule,
    TranslocoPipe,
    TabCount,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiDataList,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHint,
    TuiInput,
    TuiInputNumber,
    TuiNumberFormat,
    TuiLabel,
    TuiNotification,
    TuiSkeleton,
    TuiTabs,
    TuiTextarea,
    UserAvatar,
  ],
  selector: 'kn-task-detail',
  styleUrl: './task-detail.scss',
  templateUrl: './task-detail.html',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class TaskDetail {
  protected readonly numberFormat = injectNumberFormat();
  private readonly api = inject(TaskApi);
  private readonly commands = inject(TaskCommands);
  private readonly scmApi = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly projectId = input.required<number>();
  readonly taskId = input.required<number>();
  readonly scope = input.required<TaskScope>();
  readonly story = input<Pick<Story, 'uid' | 'name'> | null>(null);
  readonly tab = model<TaskTab>('details');
  readonly focus = model(false);
  readonly hasPrevious = input(false);
  readonly hasNext = input(false);
  readonly previous = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();

  protected readonly tabs = TASK_TABS;
  protected readonly taskSteps = TASK_STEPS;
  protected readonly tabIndex = computed(() => TASK_TABS.indexOf(this.tab()));
  protected readonly commentTotal = signal(0);
  protected readonly docsTotal = signal(0);
  /** The task's count until the panel has read the list, then the panel's. */
  protected readonly attachmentTotal = linkedSignal(() => this.task()?.attachmentCount ?? 0);

  protected selectTab(index: number): void {
    this.tab.set(TASK_TABS[index] ?? 'details');
  }
  readonly changed = output<void>();
  readonly deleted = output<void>();
  /** The copy just made, for the parent to open it. */
  readonly copied = output<Task>();

  protected readonly task = signal<Task | null>(null);
  protected readonly closeLabel = computed(() => {
    const task = this.task();
    return task
      ? this.transloco.translate('board.detail.closeTask', {
          ref: this.reference(),
          name: task.name,
        })
      : null;
  });
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  /** The "…" menu of the less frequent actions: copy, turn into story, delete. */
  protected readonly moreOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly requestClose = closeWhenSettled(
    computed(() => this.busy() || this.saving()),
    () => this.confirmDiscard(),
    () => this.closed.emit(),
  );
  protected readonly submitted = signal(false);
  protected readonly remainingDraft = signal<number | null>(null);
  private readonly comments = viewChild(CommentThread);
  protected readonly placeholders = [1, 2, 3];

  protected readonly actions = computed(() => {
    const task = this.task();
    return task ? this.context.taskActions(task, this.scope()) : null;
  });
  protected readonly readOnlyReason = computed(() => {
    if (this.context.project()?.archived && !this.context.canWrite()) {
      return 'common.archivedReadOnly';
    }
    return this.scope().sprintState === 'DONE'
      ? 'board.detail.readOnlySprintDone'
      : 'board.detail.readOnly';
  });
  protected readonly storyLabel = computed(() => {
    const story = this.task()?.storyId != null ? this.story() : null;
    return story
      ? this.transloco.translate('board.detail.story', {
          id: `${this.context.project()?.pkey ?? ''}-${story.uid}`,
          name: story.name,
        })
      : null;
  });
  /** Same reference as the Development tab and the forge links ("KAN-T17"). */
  protected readonly reference = computed(() => {
    const task = this.task();
    return task ? this.commands.reference(task) : '';
  });
  /** Path of the repository a task generated from a template belongs to. */
  protected readonly repositoryPath = signal<string | null>(null);
  private readonly repositoryId = computed(() => this.task()?.repositoryId ?? null);
  protected readonly color = computed(() => ownColor(this.task()?.color));
  /** Read-only value: the palette name, "None", or empty for a custom colour (the chip names it). */
  protected readonly colorName = computed(() => {
    const color = this.color();
    if (!color) {
      return this.transloco.translate('common.noColor');
    }
    const name = COLOR_NAMES[color];
    return name ? this.transloco.translate(`common.colorNames.${name}`) : '';
  });
  protected readonly colorLabel = computed(
    () =>
      this.colorName() || this.transloco.translate('common.customColor', { value: this.color() }),
  );
  protected readonly responsibleName = computed(() => {
    const user = this.task()?.responsible;
    return user ? userName(user) : this.transloco.translate('board.task.unassigned');
  });

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(3000)],
    }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(5000)] }),
    color: optionalColorControl(),
    tags: new FormControl<string[]>([], { nonNullable: true }),
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  /** Changes of others: the task, its form and remaining time kept while edited, its deletion. */
  protected readonly live = followItem<Task>({
    entity: 'task',
    projectId: () => this.projectId(),
    id: () => this.taskId(),
    current: () => this.task(),
    dirty: () => !this.formClean(),
    // Only what is being edited: a change of another field is shown without a notice.
    edited: (task) => ({
      form: this.formEdited() ? taskFormValue(task) : null,
      estimation: this.remainingPicked() ? task.estimation : null,
    }),
    apply: (task) => this.apply(task),
    show: (task) => this.show(task),
    read: (projectId, id) => this.api.get(projectId, id),
    label: (task) => this.commands.reference(task),
    removed: () => this.deleted.emit(),
  });

  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly notesError = computed(() => this.error('notes'));
  protected readonly colorError = computed(() => this.error('color'));

  constructor() {
    effect(() => {
      const id = this.taskId();
      untracked(() => this.load(id));
    });
    effect(() => {
      const repositoryId = this.repositoryId();
      untracked(() => this.loadRepository(repositoryId));
    });
    returnFocusOnClose();
  }

  private loadRepository(repositoryId: number | null): void {
    this.repositoryPath.set(null);
    if (repositoryId === null || !this.context.canViewRepositories()) {
      return;
    }
    this.scmApi
      .repositories(this.projectId())
      .pipe(catchError(() => of<ScmRepository[]>([])))
      .subscribe((repositories) =>
        this.repositoryPath.set(
          repositories.find(({ id }) => id === repositoryId)?.fullPath ?? null,
        ),
      );
  }

  protected submitOnEnter(event: Event): void {
    event.preventDefault();
    this.save();
  }

  protected onEscape(event: Event): void {
    if (escapeClosesPanel(event)) {
      this.requestClose();
    }
  }

  canClose(): boolean {
    return this.formClean() && !this.comments()?.dirty();
  }

  private formClean(): boolean {
    return !this.formEdited() && !this.remainingPicked();
  }

  private formEdited(): boolean {
    return !!this.task() && !!this.actions()?.edit && this.form.dirty;
  }

  /** A remaining time typed and not sent yet. */
  private remainingPicked(): boolean {
    const task = this.task();
    return (
      !!task &&
      !!this.actions()?.edit &&
      (this.remainingDraft() ?? null) !== (task.estimation ?? null)
    );
  }

  /** Emits once the user agrees to lose unsaved edits, or right away when there are none. */
  confirmDiscard(): Observable<boolean> {
    if (this.canClose()) {
      return of(true);
    }
    return confirmAction(
      this.dialogs,
      this.transloco,
      'common.discardTitle',
      'common.discardConfirm',
      undefined,
      'common.discard',
      'primary-destructive',
      'common.keepEditing',
    );
  }

  protected load(id = this.taskId()): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.failed.set(false);
    this.api.get(this.projectId(), id).subscribe({
      next: (task) => {
        this.apply(task);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (apiError(error).code === 'TASK_NOT_FOUND') {
          this.notFound.set(true);
        } else {
          this.failed.set(true);
        }
      },
    });
  }

  protected save(): void {
    const thread = this.comments();
    if (thread?.editDirty()) {
      thread.confirmDiscardEdit().subscribe(() => this.save());
      return;
    }
    this.submitted.set(true);
    const task = this.task();
    if (!task || !this.actions()?.edit || this.form.invalid || this.saving()) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .update(this.projectId(), task.id, {
        name: value.name,
        description: value.description,
        notes: value.notes,
        estimation: task.estimation,
        color: value.color || null,
        tags: value.tags,
      })
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.apply(saved);
          this.changed.emit();
          this.success('board.detail.saved');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.fail(error);
        },
      });
  }

  protected updateRemaining(): void {
    const value = this.remainingDraft();
    if (value === null || value < 0) {
      return;
    }
    const task = this.task();
    if (task) {
      this.run(this.commands.setRemaining(this.projectId(), task, value), [
        'kn-task-detail-remaining-button',
      ]);
    }
  }

  protected take(): void {
    this.run(this.commanded('take'), [
      'kn-task-detail-release-button',
      'kn-task-detail-take-button',
      'kn-task-detail-block-button',
    ]);
  }

  protected release(): void {
    this.run(this.commanded('release'), [
      'kn-task-detail-take-button',
      'kn-task-detail-release-button',
      'kn-task-detail-block-button',
    ]);
  }

  protected toggleBlocked(): void {
    this.run(this.commanded('toggleBlocked'), ['kn-task-detail-block-button']);
  }

  protected copy(): void {
    this.command(
      (task) => this.commands.copy(this.projectId(), task),
      (copy) => {
        this.changed.emit();
        this.copied.emit(copy);
      },
    );
  }

  protected turnIntoStory(): void {
    this.command(
      (task) => this.commands.turnIntoStory(this.projectId(), task),
      () => this.deleted.emit(),
    );
  }

  /** A task moved out of its sprint leaves the board that shows it, so the panel closes with it. */
  protected moveToStory(): void {
    const sprintId = this.task()?.sprintId;
    this.command(
      (task) => this.commands.moveToStory(this.projectId(), task),
      (moved) => (moved.sprintId === sprintId ? this.changed.emit() : this.deleted.emit()),
    );
  }

  protected remove(): void {
    this.command(
      (task) => this.commands.remove(this.projectId(), task),
      () => this.deleted.emit(),
    );
  }

  private commanded(command: 'take' | 'release' | 'toggleBlocked'): Observable<TaskOutcome<Task>> {
    const task = this.task();
    return task ? this.commands[command](this.projectId(), task) : EMPTY;
  }

  /**
   * A menu action; a failure was already told and leaves the task as it was. Busy until it ends
   * (confirmation included), so the panel neither repeats it nor closes halfway through.
   */
  private command<T>(
    request: (task: Task) => Observable<TaskOutcome<T>>,
    done: (value: T) => void,
  ): void {
    const task = this.task();
    this.moreOpen.set(false);
    if (!task) {
      return;
    }
    // The option goes with the menu: the menu button takes the focus first, so that a confirmation
    // or the story picker gives it back there on close.
    this.host.querySelector<HTMLElement>('[data-testid="kn-task-detail-more-button"]')?.focus();
    this.busy.set(true);
    request(task)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe((outcome) => {
        if (outcome.ok) {
          done(outcome.value);
        }
      });
  }

  private apply(task: Task): void {
    this.live.settle();
    this.task.set(task);
    this.remainingDraft.set(task.estimation);
    this.form.reset(taskFormValue(task));
    this.submitted.set(false);
  }

  /** The new version, except what the user is editing: typed fields, a typed remaining time. */
  private show(task: Task): void {
    const remainingPicked = this.remainingPicked();
    const formEdited = this.formEdited();
    this.task.set(task);
    if (!remainingPicked) {
      this.remainingDraft.set(task.estimation);
    }
    if (!formEdited) {
      this.form.reset(taskFormValue(task));
    }
  }

  // The clicked button is disabled while loading or replaced afterwards, which drops focus to the
  // body and takes Escape handling away from the drawer.
  private run(request: Observable<TaskOutcome<Task>>, focusIds: string[]): void {
    this.busy.set(true);
    request.pipe(finalize(() => this.busy.set(false))).subscribe((outcome) => {
      if (outcome.ok) {
        this.apply(outcome.value);
      }
      this.changed.emit();
      restoreFocus(this.injector, this.host, [...focusIds, 'kn-task-detail-heading']);
    });
  }

  private error(name: Field): string | null {
    this.values();
    return this.submitted()
      ? validationMessage(
          this.transloco,
          this.form.controls[name].errors,
          name === 'color' ? 'validation.color' : undefined,
        )
      : null;
  }

  private success(key: string): void {
    this.notifications.open(this.transloco.translate(key), { appearance: 'positive' }).subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
