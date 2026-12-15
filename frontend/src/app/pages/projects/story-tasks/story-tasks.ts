// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  afterNextRender,
  Injector,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiNotificationService } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { apiError, errorMessage } from '../../../core/api-error';
import { TaskApi } from '../../../core/board/task-api';
import { liveFeed } from '../../../core/events/live-feed';
import { applyChange } from '../../../core/events/live-order';
import { restoreFocus } from '../../../core/focus';
import { ProjectContext } from '../../../core/project/project-context';
import { StoryState } from '../../../model/backlog';
import { KanopEvent } from '../../../model/event';
import { SprintState } from '../../../model/planning';
import { TASK_STATES, Task, TaskState } from '../../../model/task';
import { userName } from '../../../model/user';
import { StoryTaskCreate } from '../story-task-create/story-task-create';
import { StoryTaskGenerate } from '../story-task-generate/story-task-generate';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { OwnColorMark } from '../../../shared/own-color-mark/own-color-mark';
import { TaskStateBadge } from '../../../shared/task-state/task-state';
import { ownColor } from '../../../core/color/own-color';

/** Server order of a story's tasks: by state, then rank. */
function byStateAndRank(a: Task, b: Task): number {
  return (
    TASK_STATES.indexOf(a.state) - TASK_STATES.indexOf(b.state) || a.rank - b.rank || a.id - b.id
  );
}

/**
 * Tasks tab of the story details panel, as legacy: the list (a row opens the task details), the
 * "new task" footer and "Generate tasks" from a story template. A Kanban project has no task
 * board, so the tab also moves its tasks along their states (no sprint needed).
 */
@Component({
  imports: [
    OwnColorMark,
    LocalizedNumberPipe,
    StoryTaskCreate,
    StoryTaskGenerate,
    TaskStateBadge,
    TranslocoPipe,
    TuiButton,
    TuiHint,
    TuiSkeleton,
    UserAvatar,
  ],
  selector: 'kn-story-tasks',
  templateUrl: './story-tasks.html',
  styleUrl: './story-tasks.scss',
})
export class StoryTasks {
  private readonly api = inject(TaskApi);
  private readonly context = inject(ProjectContext);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  readonly storyState = input.required<StoryState>();
  /** State of the story's sprint; null outside any sprint (backlog, Kanban). */
  readonly sprintState = input<SprintState | null>(null);
  /** Template the story was created from, pre-selected by "Generate tasks". */
  readonly templateId = input<number | null>(null);
  readonly opened = output<Task>();
  /** Tasks were added or moved: the story's counters changed. */
  readonly changed = output<void>();

  private readonly generator = viewChild(StoryTaskGenerate);
  private readonly items = signal<Task[]>([]);
  /** Tasks of this story changed elsewhere; the list's read holds them (see `liveFeed`). */
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.receive(event),
    reset: () => this.reload(),
  });
  private readonly readList = this.live.latest();
  readonly tasks = this.items.asReadonly();
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly userName = userName;
  protected readonly ownColor = ownColor;
  protected readonly canAdvance = computed(
    () => this.context.isKanban() && this.context.canWriteTasks(),
  );
  protected readonly canCreate = computed(() =>
    this.context.canCreateStoryTask(this.sprintState(), this.storyState()),
  );

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const storyId = this.storyId();
      untracked(() => this.load(projectId, storyId, true));
    });
  }

  /** Tasks of this story changed elsewhere (the story's counters come with its own event). */
  private receive(event: KanopEvent): void {
    if (event.entity !== 'task') {
      return;
    }
    const storyId = this.storyId();
    this.items.update((tasks) =>
      applyChange(tasks, event, {
        belongs: (task) => task.storyId === storyId,
        order: byStateAndRank,
      }),
    );
  }

  /** Reloads in place (no skeleton), so the focused control survives; `focusIds` as `restoreFocus`. */
  reload(focusIds: string[] = []): void {
    this.load(this.projectId(), this.storyId(), false, focusIds);
  }

  /** The story menu's "Generate tasks" lands on the template picker. */
  focusGenerate(): void {
    this.generator()?.focus();
  }

  /** The state a task moves to next (TODO, in progress, done), or null once done. */
  protected nextState(task: Task): TaskState | null {
    return TASK_STATES[TASK_STATES.indexOf(task.state) + 1] ?? null;
  }

  protected rowId(task: Task): string {
    return `kn-story-task-${task.uid}`;
  }

  /**
   * After a move the focus stays on the task's next move, else goes to the next task's move (a
   * done task has none), else to the task itself, as `keepFocus` on the task board.
   */
  protected advance(task: Task, state: TaskState): void {
    const list = this.items();
    const following = list.slice(list.indexOf(task) + 1).find((other) => this.nextState(other));
    const focusIds = [
      `${this.rowId(task)}-advance`,
      ...(following ? [`${this.rowId(following)}-advance`] : []),
      `${this.rowId(task)}-open`,
    ];
    this.api.setState(this.projectId(), task.id, state).subscribe({
      next: () => {
        this.changed.emit();
        this.load(this.projectId(), this.storyId(), false, focusIds);
      },
      error: (error: unknown) =>
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe(),
    });
  }

  protected onAdded(task: Task | null = null): void {
    this.changed.emit();
    this.load(this.projectId(), this.storyId(), false, [], task);
  }

  private load(
    projectId: number,
    storyId: number,
    initial: boolean,
    focusIds: string[] = [],
    reveal: Task | null = null,
  ): void {
    if (initial) {
      this.loading.set(true);
    }
    this.failed.set(false);
    this.readList(this.api.listByStory(projectId, storyId)).subscribe({
      next: (tasks) => {
        this.items.set(tasks);
        this.loading.set(false);
        if (focusIds.length > 0) {
          restoreFocus(this.injector, this.host, focusIds);
        }
        if (reveal) {
          afterNextRender(() => this.revealRow(reveal), { injector: this.injector });
        }
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  /** A task added at the end of a long list is scrolled into view, not left below the fold. */
  private revealRow(task: Task): void {
    this.host
      .querySelector<HTMLElement>(`[data-testid="${this.rowId(task)}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }
}
