// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiIcon,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, forkJoin } from 'rxjs';
import { featureLookup } from '../../../core/backlog/feature-lookup';
import { liveFeed } from '../../../core/events/live-feed';
import { applyChange, byPosition } from '../../../core/events/live-order';
import { KanopEvent } from '../../../model/event';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { StoryApi } from '../../../core/backlog/story-api';
import { BoardColumnApi } from '../../../core/board/board-column-api';
import { ColumnNamePipe, columnDisplayName } from '../../../core/board/column-name-pipe';
import { KanbanApi } from '../../../core/board/kanban-api';
import { TaskApi } from '../../../core/board/task-api';
import { STORY_PARAM, TASK_PARAM, linkDetail } from '../../../core/details/detail-link';
import { neighbourOf } from '../../../core/details/neighbour';
import { currentMemberIds } from '../../../core/project/current-member-ids';
import { ProjectContext } from '../../../core/project/project-context';
import { Feature, Story, StoryState, onKanbanBoard } from '../../../model/backlog';
import { BoardColumn, ColumnCategory, columnFor, columnKey } from '../../../model/board-column';
import { Task } from '../../../model/task';
import { DropList } from '../../../shared/drop-list/drop-list';
import { DetailsDrawer } from '../../../shared/details-drawer/details-drawer';
import { RevealSelected } from '../../../shared/reveal-selected/reveal-selected';
import { StoryNote } from '../../../shared/story-note/story-note';
import { STORY_TABS, StoryDetail, StoryTab } from '../story-detail/story-detail';
import { openPokerVotes } from '../../../core/poker/open-votes';
import { TASK_TABS, TaskTab } from '../task-detail/task-detail';
import {
  MemberFilter,
  distinctUsers,
  matchesMembers,
} from '../../../shared/member-filter/member-filter';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { StickyHead } from '../../../shared/sticky-head/sticky-head';
import { CreateActions } from '../../../core/layout/create-actions/create-actions';

/** Story state category on the Kanban board (accepted and estimated stories are still to do). */
export function kanbanCategory(state: StoryState): ColumnCategory {
  return state === 'IN_PROGRESS' || state === 'DONE' ? state : 'TODO';
}

/** Story events of one move or edit arrive together; their order read waits for the last one. */
export const REORDER_DELAY_MS = 150;

/** Kanban board: accepted stories outside sprints flow through the project's Kanban columns. */
@Component({
  imports: [
    PageHeader,
    PageToolbar,
    StickyHead,
    MemberFilter,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    CdkScrollable,
    DropList,
    DetailsDrawer,
    RevealSelected,
    StoryDetail,
    StoryNote,
    TranslocoPipe,
    ColumnNamePipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-project-kanban',
  templateUrl: './project-kanban.html',
  styleUrl: './project-kanban.scss',
})
export class ProjectKanban {
  private readonly kanbanApi = inject(KanbanApi);
  private readonly columnApi = inject(BoardColumnApi);
  private readonly featureApi = inject(FeatureApi);
  private readonly storyApi = inject(StoryApi);
  private readonly taskApi = inject(TaskApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);
  private readonly createActions = inject(CreateActions);
  private readonly detail = viewChild(StoryDetail);

  protected readonly columns = signal<BoardColumn[]>([]);
  protected readonly stories = signal<Story[]>([]);
  protected readonly features = signal<Feature[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly loaded = signal(false);
  /** The lists hold the current project's board. */
  private readonly ready = computed(() => this.loaded() && !this.loading() && !this.failed());
  protected readonly selectedId = signal<number | null>(null);
  /** Task of the open story shown in its place (opened from the story's Tasks tab). */
  protected readonly selectedTaskId = signal<number | null>(null);
  protected readonly detailTab = signal<StoryTab>('details');
  protected readonly taskTab = signal<TaskTab>('details');
  private readonly storyLink = linkDetail(STORY_PARAM, {
    notFound: 'STORY_NOT_FOUND',
    tabs: STORY_TABS,
    tab: this.detailTab,
  });
  private readonly taskLink = linkDetail(TASK_PARAM, {
    notFound: 'TASK_NOT_FOUND',
    tabs: TASK_TABS,
    tab: this.taskTab,
  });
  protected readonly detailFocus = signal(false);
  protected readonly announcement = signal('');
  protected readonly openMenu = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];

  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  protected readonly pokerVotes = openPokerVotes(this.projectId);
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.applyEvent(event),
    reset: () => this.refresh(),
  });
  /** Every read of the board: a newer one (refresh, `reset`, order read) cancels an older one. */
  private readonly readBoard = this.live.latest();
  /** A story of the board changed elsewhere: the board is read again for its order (`applyEvent`). */
  private readonly reorders = new Subject<void>();
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly canMove = this.context.canMoveKanbanStories;
  protected readonly canCreateStory = this.context.canCreateStory;
  protected readonly featureOf = featureLookup(this.features);
  /** Stories per column id, in Kanban order. */
  protected readonly cells = computed(() => {
    const cells: Record<number, Story[]> = {};
    for (const column of this.columns()) {
      cells[column.id] = [];
    }
    for (const story of this.stories()) {
      const column = this.columnOf(story);
      if (column) {
        cells[column.id].push(story);
      }
    }
    return cells;
  });
  protected readonly creatorFilter = signal<readonly number[]>([]);
  protected readonly currentMembers = currentMemberIds();
  protected readonly creators = computed(() =>
    distinctUsers(this.stories().map((story) => story.creator)),
  );
  /** Ranks count every story of a column, so a filtered column is not reordered by dragging. */
  protected readonly filtering = computed(() => this.creatorFilter().length > 0);
  /** The stories each column shows; counts and WIP limits keep reading `cells`. */
  protected readonly shownCells = computed(() => {
    const cells = this.cells();
    const selected = this.creatorFilter();
    if (selected.length === 0) {
      return cells;
    }
    const shown: Record<number, Story[]> = {};
    for (const column of this.columns()) {
      shown[column.id] = cells[column.id].filter((story) =>
        matchesMembers(story.creator, selected),
      );
    }
    return shown;
  });
  protected readonly noMatch = computed(
    () =>
      this.filtering() && Object.values(this.shownCells()).every((stories) => stories.length === 0),
  );

  constructor() {
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => this.load(id, true));
      }
    });
    effect(() => {
      const projectId = this.projectId();
      const storyId = this.storyLink.id();
      const taskId = this.taskLink.id();
      if (projectId !== null && this.ready()) {
        untracked(() => this.followLink(projectId, storyId, taskId));
      }
    });
    this.reorders
      .pipe(debounceTime(REORDER_DELAY_MS), takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  /**
   * A change made elsewhere (push.md R.4). A story is put in place at once; its rank in the
   * column (`kanbanRank`) is not in the DTO, and a move renumbers the others with no visible
   * change, so a burst of story events is followed by one read of the board, through the same
   * `readBoard` as every other read.
   */
  private applyEvent(event: KanopEvent): void {
    switch (event.entity) {
      case 'story': {
        this.stories.update((stories) => applyChange(stories, event, { belongs: onKanbanBoard }));
        const story = event.item as Story | null;
        if (story !== null && onKanbanBoard(story)) {
          this.reorders.next();
        }
        break;
      }
      case 'boardColumn':
        this.columns.update((columns) =>
          applyChange(columns, event, {
            belongs: (column) => column.board === 'KANBAN',
            order: byPosition,
          }),
        );
        break;
      case 'feature':
        this.features.update((features) => applyChange(features, event));
        break;
    }
  }

  /**
   * The URL changed (a link, Back, Forward): the panel shows what it names, or closes. A task is
   * shown inside its story's details, so `?task=` alone is enough: its story is read from it, and
   * a story param next to it is dropped. A story the board does not show is refused.
   */
  private followLink(projectId: number, storyId: number | null, taskId: number | null): void {
    if (taskId !== null) {
      if (storyId !== null) {
        this.storyLink.drop();
      } else if (taskId !== this.selectedTaskId()) {
        this.taskLink.resolve(taskId, this.taskApi.get(projectId, taskId), (task) =>
          this.openTaskStory(projectId, task),
        );
      }
    } else if (storyId === null) {
      this.hide();
    } else if (storyId === this.selectedId() || this.isShown(storyId)) {
      this.show(storyId);
    } else {
      this.storyLink.resolve(storyId, this.storyApi.get(projectId, storyId), (story) =>
        onKanbanBoard(story) ? this.show(story.id) : this.storyLink.fail(),
      );
    }
  }

  private openTaskStory(projectId: number, task: Task): void {
    const storyId = task.storyId;
    if (storyId === null) {
      this.taskLink.fail();
    } else if (this.isShown(storyId)) {
      this.show(storyId, task.id);
    } else {
      this.taskLink.resolve(task.id, this.storyApi.get(projectId, storyId), (story) =>
        onKanbanBoard(story) ? this.show(story.id, task.id) : this.taskLink.fail(),
      );
    }
  }

  private isShown(storyId: number): boolean {
    return this.stories().some((story) => story.id === storyId);
  }

  private show(storyId: number, taskId: number | null = null): void {
    this.selectedId.set(storyId);
    this.selectedTaskId.set(taskId);
  }

  private hide(): void {
    this.selectedId.set(null);
    this.selectedTaskId.set(null);
    this.detailFocus.set(false);
  }

  protected columnOf(story: Story): BoardColumn | null {
    return columnFor(this.columns(), story.kanbanColumnId, kanbanCategory(story.state));
  }

  protected columnKey(column: BoardColumn): string {
    return columnKey(this.columns(), column);
  }

  protected overLimit(column: BoardColumn): boolean {
    return column.wipLimit !== null && (this.cells()[column.id]?.length ?? 0) >= column.wipLimit;
  }

  protected label(story: Story): string {
    return `${this.pkey()}-${story.uid}`;
  }

  protected openStory(story: Story): void {
    const open = () => {
      if (this.pokerVotes.has(story.id)) {
        this.detailTab.set('poker');
      }
      this.show(story.id);
      this.storyLink.open(story.id);
      this.taskLink.close();
    };
    const detail = this.detail();
    if (!detail || this.selectedId() === story.id) {
      open();
      return;
    }
    detail.confirmDiscard().subscribe(open);
  }

  /** The story's Tasks tab opened a task in its place, or closed it back to the story. */
  protected onTaskToggled(taskId: number | null): void {
    const storyId = this.selectedId();
    this.selectedTaskId.set(taskId);
    if (taskId !== null) {
      this.taskLink.open(taskId);
      this.storyLink.close();
    } else if (storyId !== null) {
      this.taskLink.close();
      this.storyLink.open(storyId);
    }
  }

  protected neighbour(step: -1 | 1): Story | null {
    return neighbourOf(Object.values(this.shownCells()), this.selectedId(), step);
  }

  protected openNeighbour(step: -1 | 1): void {
    const story = this.neighbour(step);
    if (story) {
      this.openStory(story);
    }
  }

  protected closeStory(): void {
    this.hide();
    this.storyLink.close();
    this.taskLink.close();
  }

  /** A deleted story leaves no history entry to come back to. */
  protected onDeleted(): void {
    this.hide();
    this.storyLink.drop();
    this.taskLink.drop();
    this.refresh();
  }

  protected onDrop(event: CdkDragDrop<BoardColumn, BoardColumn, Story>): void {
    const story = event.item.data;
    const column = event.container.data;
    const from = event.previousContainer.data;
    if (from.id === column.id && event.previousIndex === event.currentIndex) {
      return;
    }
    this.move(story, column, event.currentIndex + 1);
  }

  /** Keyboard alternative to dragging: the note's menu moves it to another column. */
  protected moveTo(story: Story, column: BoardColumn): void {
    this.move(story, column, (this.cells()[column.id]?.length ?? 0) + 1);
  }

  /** Same story creation as the header "Create" menu: the story starts in the sandbox. */
  protected createStory(): void {
    this.createActions.run('story');
  }

  protected refresh(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, false);
    }
  }

  protected retry(): void {
    this.refresh();
  }

  private move(story: Story, column: BoardColumn, rank: number): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    this.stories.update((all) =>
      all.map((other) => (other.id === story.id ? { ...other, kanbanColumnId: column.id } : other)),
    );
    this.kanbanApi.move(projectId, story.id, column.id, rank).subscribe({
      next: () => {
        const message = this.transloco.translate('kanban.moved', {
          id: this.label(story),
          column: columnDisplayName(this.transloco, column.name),
        });
        this.announcement.set(message);
        this.notifications.open(message, { appearance: 'positive' }).subscribe();
        this.refresh();
      },
      error: (error: unknown) => {
        const message = errorMessage(this.transloco, apiError(error).code);
        this.announcement.set(message);
        this.notifications.open(message, { appearance: 'negative' }).subscribe();
        this.refresh();
      },
    });
  }

  private load(projectId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
      this.loaded.set(false);
    }
    this.failed.set(false);
    this.readBoard(
      forkJoin({
        columns: this.columnApi.list(projectId, 'KANBAN'),
        stories: this.kanbanApi.list(projectId),
        features: this.featureApi.list(projectId),
      }),
    ).subscribe({
      next: ({ columns, stories, features }) => {
        this.columns.set(columns);
        this.stories.set(stories);
        this.features.set(features);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }
}
