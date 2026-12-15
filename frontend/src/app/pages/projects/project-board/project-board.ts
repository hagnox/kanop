// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialog,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiIcon,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiChevron, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Observable, Subscription, filter, forkJoin, map, of, switchMap } from 'rxjs';
import { featureLookup } from '../../../core/backlog/feature-lookup';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { CreateActions } from '../../../core/layout/create-actions/create-actions';
import { restoreFocus } from '../../../core/focus';
import { moveItem, neighbourIndex } from '../../../core/backlog/rank';
import { StoryApi } from '../../../core/backlog/story-api';
import { TaskApi } from '../../../core/board/task-api';
import { TaskCommand, TaskCommands } from '../../../core/board/task-commands';
import {
  CellTarget,
  NO_TASK_ACTIONS,
  RowTarget,
  TaskActions,
  TaskScope,
  applyMove,
  applyRanks,
  canDropTask,
  rowMoveTargets,
  dropTaskAction,
  TASK_FILTERS,
  TaskFilter,
  filterTasks,
  searchTasks,
  doneTasksFolded,
  rowKeyOf,
} from '../../../core/board/task-rules';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { formatRange } from '../../../core/planning/format';
import { groupSprintsByRelease } from '../../../core/planning/sprint-groups';
import { ScrollsSideways } from '../../../shared/scrolls-sideways/scrolls-sideways';
import { SprintGroupList } from '../../../shared/sprint-group-list/sprint-group-list';
import { ToolbarMenu, ToolbarMenuOption } from '../../../shared/toolbar-menu/toolbar-menu';
import { sprintCountdown, storyPlanActions } from '../../../core/planning/planning-rules';
import { ReleaseApi } from '../../../core/planning/release-api';
import { SprintApi } from '../../../core/planning/sprint-api';
import { Auth } from '../../../core/auth/auth';
import { currentMemberIds } from '../../../core/project/current-member-ids';
import { ProjectPreferencesApi } from '../../../core/project/project-preferences-api';
import { ProjectContext } from '../../../core/project/project-context';
import { hasRef } from '../../../core/project/project-ref';
import { DetailQuery } from '../../../core/details/detail-query';
import { Feature, Story, storyStateAppearance, storyStateIcon } from '../../../model/backlog';
import { Release, Sprint } from '../../../model/planning';
import { SprintTaskType, Task } from '../../../model/task';
import { BoardColumn, columnFor, columnKey } from '../../../model/board-column';
import { BoardColumnApi } from '../../../core/board/board-column-api';
import { ColumnNamePipe, columnDisplayName } from '../../../core/board/column-name-pipe';
import { SprintReport } from '../sprint-report/sprint-report';
import { sprintReportName } from '../../../core/reports/report-chart';
import { STORY_TABS, StoryDetail, StoryTab } from '../story-detail/story-detail';
import { DropList } from '../../../shared/drop-list/drop-list';
import { DetailsDrawer } from '../../../shared/details-drawer/details-drawer';
import { RevealSelected, SELECTED_NOTE } from '../../../shared/reveal-selected/reveal-selected';
import { DetailLink, STORY_PARAM, TASK_PARAM, linkDetail } from '../../../core/details/detail-link';
import { neighbourOf } from '../../../core/details/neighbour';
import { TaskCard } from '../task-card/task-card';
import { openTaskCreateDialog } from '../task-create-dialog/task-create-dialog';
import { TASK_TABS, TaskDetail, TaskTab } from '../task-detail/task-detail';
import { confirmStoryDone } from '../../../core/backlog/story-done';
import { confirmStoryUnplan, copyStoryPermalink } from '../../../core/backlog/story-menu-actions';
import { StoryMenuAction, storyMenu } from '../../../core/backlog/story-actions';
import { BoardStoryAction, BoardStoryLane } from './board-story-lane/board-story-lane';
import { liveFeed } from '../../../core/events/live-feed';
import { applyChange, byOrderNumber, byPosition, byRank } from '../../../core/events/live-order';
import { KanopEvent } from '../../../model/event';
import { referenceOf } from '../../../core/scm/reference';
import { offerSprintToAssistant } from '../../../core/assistant/assistant-context';
import {
  MemberFilter,
  distinctUsers,
  matchesMembers,
} from '../../../shared/member-filter/member-filter';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { StickyHead } from '../../../shared/sticky-head/sticky-head';
import { PageSearch } from '../../../shared/page-search/page-search';
import { sprintPrintLink } from '../../../core/print/print-links';

export interface BoardRow {
  key: string;
  type: 'STORY' | SprintTaskType;
  story: Story | null;
  /** Tasks per board column id, ordered by rank. */
  cells: Record<number, Task[]>;
}

/** Sprint picker order. */
export function bySprintStart(a: Sprint, b: Sprint): number {
  return a.startDate.localeCompare(b.startDate) || a.orderNumber - b.orderNumber;
}

export function defaultBoardSprint(byStartDate: Sprint[]): Sprint | null {
  return (
    byStartDate.find((sprint) => sprint.state === 'IN_PROGRESS') ??
    byStartDate.find((sprint) => sprint.state === 'WAIT') ??
    [...byStartDate].reverse().find((sprint) => sprint.state === 'DONE') ??
    null
  );
}

@Component({
  imports: [
    MemberFilter,
    PageHeader,
    PageSearch,
    PageToolbar,
    StickyHead,
    BoardStoryLane,
    LocalizedNumberPipe,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    CdkScrollable,
    DropList,
    RouterLink,
    ScrollsSideways,
    SprintGroupList,
    SprintReport,
    DetailsDrawer,
    RevealSelected,
    StoryDetail,
    TaskCard,
    TaskDetail,
    ToolbarMenu,
    PluralKeyPipe,
    TranslocoPipe,
    ColumnNamePipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDialog,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-project-board',
  styleUrl: './project-board.scss',
  templateUrl: './project-board.html',
})
export class ProjectBoard {
  private readonly releaseApi = inject(ReleaseApi);
  private readonly sprintApi = inject(SprintApi);
  private readonly storyApi = inject(StoryApi);
  private readonly taskApi = inject(TaskApi);
  private readonly commands = inject(TaskCommands);
  private readonly featureApi = inject(FeatureApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly query = inject(DetailQuery);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private pendingFocus: string[] = [];
  protected readonly context = inject(ProjectContext);

  protected readonly sprints = signal<Sprint[]>([]);
  protected readonly selectedSprintId = signal<number | null>(null);
  protected readonly selectedReleaseName = computed(() => {
    const sprint = this.sprint();
    return sprint ? this.releaseName(sprint.releaseId) : '';
  });
  protected readonly stories = signal<Story[]>([]);
  protected readonly tasks = signal<Task[]>([]);
  protected readonly features = signal<Feature[]>([]);
  protected readonly featureOf = featureLookup(this.features);
  protected readonly selectedStoryId = signal<number | null>(null);
  protected readonly selectedTaskId = signal<number | null>(null);
  /** A story and a task can share an id: the kind is part of the key. */
  protected readonly revealKey = computed(() => {
    const taskId = this.selectedTaskId();
    const storyId = this.selectedStoryId();
    return taskId !== null ? `task-${taskId}` : storyId !== null ? `story-${storyId}` : null;
  });
  protected readonly revealTarget = `${SELECTED_NOTE}, .row.selected .story-open`;
  protected readonly storyTab = signal<StoryTab>('details');
  protected readonly taskTab = signal<TaskTab>('details');
  private readonly storyLink = linkDetail(STORY_PARAM, {
    notFound: 'STORY_NOT_FOUND',
    tabs: STORY_TABS,
    tab: this.storyTab,
  });
  private readonly taskLink = linkDetail(TASK_PARAM, {
    notFound: 'TASK_NOT_FOUND',
    tabs: TASK_TABS,
    tab: this.taskTab,
  });
  /**
   * Linked item (`task:12`) whose sprint was loaded to show it: still missing after that, it is
   * reported. Reset when the URL names another item and when a load fails.
   */
  private located: string | null = null;
  /** The running board load: a newer one cancels it, so an older answer never lands last. */
  private boardLoad = Subscription.EMPTY;
  protected readonly detailFocus = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly loaded = signal(false);
  /** The lists hold the selected sprint's stories and tasks. */
  private readonly boardReady = computed(() => this.loaded() && !this.loading() && !this.failed());
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly announcement = signal('');
  protected readonly placeholders = [1, 2, 3];
  protected readonly columns = signal<BoardColumn[]>([]);
  protected readonly sprintTypes: SprintTaskType[] = ['URGENT', 'RECURRENT'];

  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.applyEvent(event),
    reset: () => this.refresh(),
  });
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly adminOnArchived = computed(() => this.archived() && this.context.canWrite());
  protected readonly failureMessage = computed(() =>
    errorMessage(this.transloco, this.failureCode()),
  );
  private readonly releases = signal<Release[]>([]);
  protected readonly sprintGroups = computed(() =>
    groupSprintsByRelease(this.sprints(), this.releases()),
  );
  protected readonly sprint = computed(
    () => this.sprints().find((candidate) => candidate.id === this.selectedSprintId()) ?? null,
  );
  protected readonly running = computed(() => this.sprint()?.state === 'IN_PROGRESS');
  protected readonly printLink = computed(() => {
    const sprint = this.sprint();
    return sprint === null ? null : sprintPrintLink(this.context.key() ?? '', sprint.ref);
  });
  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly reportOpen = signal(false);
  /** Below desktop width the header lacks room for the picker and a labelled button. */
  protected readonly reportOptions = computed(() => {
    this.translation();
    return { label: this.transloco.translate('reports.open'), size: 'l' as const };
  });
  protected readonly reportName = computed(() => {
    this.translation();
    const sprint = this.sprint();
    return sprint
      ? sprintReportName(
          this.transloco.translate('planning.sprints.title', { index: sprint.index }),
          sprint.goal,
        )
      : '';
  });
  protected readonly canPlan = this.context.canPlanStories;
  protected readonly notice = computed<'archived' | 'readOnly' | 'wait' | 'done' | null>(() => {
    if (this.archived()) {
      return 'archived';
    }
    if (!this.context.canWriteTasks()) {
      return 'readOnly';
    }
    const state = this.sprint()?.state;
    return state === 'WAIT' ? 'wait' : state === 'DONE' ? 'done' : null;
  });
  protected readonly countdown = computed(() => {
    const sprint = this.sprint();
    return sprint ? sprintCountdown(sprint.startDate, sprint.endDate) : null;
  });
  protected readonly taskFilter = signal<TaskFilter>('ALL');
  protected readonly search = signal('');
  protected readonly responsibleFilter = signal<readonly number[]>([]);
  protected readonly currentMembers = currentMemberIds();
  protected readonly responsibles = computed(() =>
    distinctUsers(this.tasks().map((task) => task.responsible)),
  );
  /** Rows whose folded done tasks the user unfolded. */
  protected readonly unfolded = signal<ReadonlySet<string>>(new Set());
  private readonly auth = inject(Auth);
  private readonly columnApi = inject(BoardColumnApi);
  private readonly preferencesApi = inject(ProjectPreferencesApi);
  /** Rows of sprint tasks the project shows (preferences); both until they are read. */
  private readonly sprintRows = signal({ URGENT: true, RECURRENT: true });
  private readonly userId = computed(() => this.auth.me()?.id ?? null);
  protected readonly storyById = computed(
    () => new Map(this.stories().map((story) => [story.id, story])),
  );
  /** Digits of the longest story number, to line the lane names up. */
  protected readonly keyDigits = computed(() =>
    Math.max(0, ...this.rows().map((row) => (row.story ? String(row.story.uid).length : 0))),
  );
  protected readonly rows = computed<BoardRow[]>(() => {
    const byRow = new Map<string, Task[]>();
    const picked = this.responsibleFilter();
    const kept = searchTasks(
      filterTasks(this.tasks(), this.taskFilter(), this.userId()),
      this.search(),
    ).filter((task) => matchesMembers(task.responsible, picked));
    for (const task of kept) {
      const key = rowKeyOf(task);
      byRow.set(key, [...(byRow.get(key) ?? []), task]);
    }
    const build = (key: string, type: BoardRow['type'], story: Story | null): BoardRow => {
      const cells: Record<number, Task[]> = {};
      for (const column of this.columns()) {
        cells[column.id] = [];
      }
      for (const task of byRow.get(key) ?? []) {
        const column = this.columnOf(task);
        if (column) {
          cells[column.id].push(task);
        }
      }
      for (const tasks of Object.values(cells)) {
        tasks.sort((a, b) => a.rank - b.rank);
      }
      return { key, type, story, cells };
    };
    // Legacy order: urgent and recurrent swimlanes first, then one per story by rank.
    const shown = this.sprintRows();
    return [
      ...(['URGENT', 'RECURRENT'] as const)
        .filter((type) => shown[type])
        .map((type) => build(type, type, null)),
      ...this.stories().map((story) => build(`story-${story.id}`, 'STORY', story)),
    ];
  });
  /** Rows a task of each row can be moved to from the keyboard. */
  protected readonly rowTargetMap = computed(() => {
    this.translation();
    const all = this.rows().map((row): RowTarget => ({
      key: row.key,
      label: row.story
        ? `${this.storyLabel(row.story)} ${row.story.name}`
        : this.transloco.translate(`board.rows.${row.type}`),
      ...(row.story ? { storyId: row.story.id } : { lane: row.type as SprintTaskType }),
      storyDone: row.story?.state === 'DONE',
    }));
    return new Map(all.map((row) => [row.key, rowMoveTargets(all, row.key)]));
  });
  protected readonly actionMap = computed(() => {
    const sprintState = this.sprint()?.state;
    const map = new Map<number, TaskActions>();
    if (sprintState) {
      for (const task of this.tasks()) {
        const story = task.storyId === null ? null : this.storyById().get(task.storyId);
        map.set(
          task.id,
          this.context.taskActions(task, { sprintState, storyState: story?.state ?? null }),
        );
      }
    }
    return map;
  });
  protected readonly counts = computed(() => {
    const counts: Record<number, number> = {};
    for (const task of this.tasks()) {
      const column = this.columnOf(task);
      if (column) {
        counts[column.id] = (counts[column.id] ?? 0) + 1;
      }
    }
    return counts;
  });
  protected readonly selectedScope = computed<TaskScope | null>(() => {
    const sprint = this.sprint();
    const task = this.tasks().find((candidate) => candidate.id === this.selectedTaskId());
    if (!sprint || !task) {
      return null;
    }
    const story = task.storyId === null ? null : this.storyById().get(task.storyId);
    return { sprintState: sprint.state, storyState: story?.state ?? null };
  });

  protected readonly selectedTaskStory = computed(() => {
    const task = this.tasks().find((candidate) => candidate.id === this.selectedTaskId());
    return task?.storyId == null ? null : (this.storyById().get(task.storyId) ?? null);
  });
  private readonly storyDetail = viewChild(StoryDetail);
  private readonly taskDetail = viewChild(TaskDetail);

  protected readonly storyAppearance = storyStateAppearance;
  protected readonly storyIcon = storyStateIcon;

  protected readonly sprintMenuOpen = signal(false);
  private readonly sprintSwitch = viewChild<ElementRef<HTMLElement>>('sprintSwitch');
  /** Menu entries name the sprint only; its state and dates are on the entry's second line. */
  protected readonly sprintOptionLabel = computed(() => {
    this.translation();
    return (sprint: Sprint) =>
      this.transloco.translate('planning.sprints.title', { index: sprint.index });
  });
  protected readonly sprintTitle = computed(() => {
    const sprint = this.sprint();
    return sprint ? this.sprintOptionLabel()(sprint) : '';
  });
  /** The visible title first (label in name), then the release, which the bar does not show. */
  protected readonly sprintSwitchLabel = computed(() => {
    this.translation();
    const sprint = this.sprintTitle();
    const release = this.selectedReleaseName();
    return release
      ? this.transloco.translate('board.sprint.switch', { sprint, release })
      : this.transloco.translate('board.sprint.switchNoRelease', { sprint });
  });
  protected readonly filterOptions = computed<ToolbarMenuOption<TaskFilter>[]>(() => {
    this.translation();
    const tasks = this.tasks();
    const userId = this.userId();
    return TASK_FILTERS.map((value) => ({
      value,
      label: this.transloco.translate(`board.filter.${value}`),
      count: filterTasks(tasks, value, userId).length,
    }));
  });

  protected sprintById(id: number): Sprint | null {
    return this.sprints().find((candidate) => candidate.id === id) ?? null;
  }

  private releaseName(releaseId: number): string {
    return this.releases().find((release) => release.id === releaseId)?.name ?? '';
  }

  protected readonly enterPredicate = (
    drag: CdkDrag<Task>,
    drop: CdkDropList<CellTarget>,
  ): boolean =>
    canDropTask(
      this.actionsOf(drag.data),
      (drag.dropContainer as CdkDropList<CellTarget>).data,
      drop.data,
    );

  constructor() {
    offerSprintToAssistant(
      computed(() => {
        const sprint = this.sprint();
        return sprint ? { id: sprint.id, name: this.sprintTitle() } : null;
      }),
    );
    inject(CreateActions)
      .created.pipe(
        filter((id) => id === 'task'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refresh());
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => {
          this.load(id, true);
          this.loadSprintRows(id);
        });
      }
    });
    effect(() => {
      const projectId = this.projectId();
      const storyId = this.storyLink.id();
      const taskId = this.taskLink.id();
      const linked = taskId !== null ? linkKey(TASK_PARAM, taskId) : linkKey(STORY_PARAM, storyId);
      untracked(() => {
        if (this.located !== linked) {
          this.located = null;
        }
      });
      if (projectId !== null && this.boardReady()) {
        untracked(() => this.followLink(projectId, storyId, taskId));
      }
    });
  }

  private loadSprintRows(projectId: number): void {
    this.preferencesApi.get(projectId).subscribe({
      next: (preferences) =>
        this.sprintRows.set({
          URGENT: preferences.displayUrgentTasks,
          RECURRENT: preferences.displayRecurrentTasks,
        }),
      // Unread preferences keep both rows: nothing is hidden by mistake.
      error: () => undefined,
    });
  }

  /**
   * The URL changed (a link, Back, Forward) or a sprint finished loading: the panel shows the
   * story or task the URL names, or closes. An item of another sprint selects that sprint first.
   * The panel shows one item: with both params, the task wins and the story param is dropped.
   */
  private followLink(projectId: number, storyId: number | null, taskId: number | null): void {
    if (taskId !== null) {
      if (storyId !== null) {
        this.storyLink.drop();
      } else if (taskId !== this.selectedTaskId()) {
        this.openLinked(projectId, this.taskLink, TASK_PARAM, taskId, this.tasks(), () =>
          this.taskApi.get(projectId, taskId),
        );
      }
    } else if (storyId === null) {
      this.select(null, null);
    } else if (storyId !== this.selectedStoryId()) {
      this.openLinked(projectId, this.storyLink, STORY_PARAM, storyId, this.stories(), () =>
        this.storyApi.get(projectId, storyId),
      );
    }
  }

  /**
   * Opens a linked item shown on the board, else reads it to load its sprint (the item then
   * opens once the sprint is loaded). An item outside every sprint of the project, unreadable,
   * deleted, or still missing once its sprint is loaded, is reported and dropped from the URL.
   */
  private openLinked(
    projectId: number,
    link: DetailLink,
    param: string,
    id: number,
    shown: readonly { id: number }[],
    read: () => Observable<{ sprintId: number | null }>,
  ): void {
    const key = linkKey(param, id);
    if (shown.some((item) => item.id === id)) {
      this.located = null;
      this.select(param === STORY_PARAM ? id : null, param === TASK_PARAM ? id : null);
      return;
    }
    if (this.located === key) {
      this.located = null;
      link.fail();
      return;
    }
    link.resolve(id, read(), ({ sprintId }) => {
      if (sprintId === null || !this.sprintById(sprintId)) {
        link.fail();
        return;
      }
      this.located = key;
      this.showSprint(projectId, sprintId);
    });
  }

  protected actionsOf(task: Task): TaskActions {
    return this.actionMap().get(task.id) ?? NO_TASK_ACTIONS;
  }

  /**
   * The story menu of the details panel, limited to what applies to a story of a sprint (estimate
   * and delete only apply in the backlog).
   */
  protected readonly storyMenus = computed(() => {
    const sprint = this.sprint();
    const canPlan = this.canPlan();
    return new Map(
      this.stories().map((story) => {
        const plan = storyPlanActions(story, sprint, canPlan);
        const actions = this.context.storyActions(story);
        const available: [BoardStoryAction, boolean][] = [
          ['done', plan.done],
          ['undone', plan.undone],
          ['shiftToNext', plan.unplan && actions.sprintMoves],
          ['copy', actions.copy],
          ['copyPermalink', true],
          ['unplan', plan.unplan && actions.sprintMoves],
        ];
        const { primary, menu } = storyMenu(
          new Set(available.filter(([, allowed]) => allowed).map(([action]) => action)),
        );
        return [story.id, (primary ? [primary, ...menu] : menu) as BoardStoryAction[]];
      }),
    );
  });

  protected storyMenuOf(story: Story): BoardStoryAction[] {
    return this.storyMenus().get(story.id) ?? [];
  }

  protected canAddTask(story: Story | null): boolean {
    return this.context.canCreateTask(this.sprint()?.state ?? null, story?.state ?? null);
  }

  protected folded(row: BoardRow, column: BoardColumn): boolean {
    return doneTasksFolded(
      column.category,
      row.cells[column.id].length,
      this.sprint()?.state ?? null,
      row.story?.state ?? null,
      this.unfolded().has(row.key),
    );
  }

  /** Done tasks are folded only when there are enough of them; Hide is offered for those rows. */
  protected foldable(row: BoardRow, column: BoardColumn): boolean {
    return (
      this.unfolded().has(row.key) &&
      doneTasksFolded(
        column.category,
        row.cells[column.id].length,
        this.sprint()?.state ?? null,
        row.story?.state ?? null,
        false,
      )
    );
  }

  protected setUnfolded(row: BoardRow, unfolded: boolean): void {
    this.unfolded.update((keys) => {
      const next = new Set(keys);
      if (unfolded) {
        next.add(row.key);
      } else {
        next.delete(row.key);
      }
      return next;
    });
  }

  protected storyLabel(story: Story): string {
    return `${this.pkey()}-${story.uid}`;
  }

  protected range(sprint: Sprint): string {
    return formatRange(sprint.startDate, sprint.endDate, this.transloco.getActiveLang());
  }

  protected cellLabel(row: BoardRow, column: BoardColumn): string {
    return this.transloco.translate('board.cell', {
      row: row.story
        ? this.storyLabel(row.story)
        : this.transloco.translate(`board.rows.${row.type}`),
      state: columnDisplayName(this.transloco, column.name),
    });
  }

  protected columnKey(column: BoardColumn): string {
    return columnKey(this.columns(), column);
  }

  protected columnOf(task: Task): BoardColumn | null {
    return columnFor(this.columns(), task.columnId, task.state);
  }

  /**
   * An urgent or recurrent lane without tasks: one thin row, its add button in the lane header
   * instead of the "+" note that made the empty lane a card high.
   */
  protected emptyLane(row: BoardRow): boolean {
    return row.type !== 'STORY' && Object.values(row.cells).every((tasks) => tasks.length === 0);
  }

  /** Legacy "+" note: last in the first To do cell of a row the user can add a task to. */
  protected addsTask(row: BoardRow, column: BoardColumn): boolean {
    return (
      !this.emptyLane(row) &&
      column === this.columns().find((candidate) => candidate.category === 'TODO') &&
      this.canAddTask(row.story) &&
      (row.story !== null || row.type !== 'STORY')
    );
  }

  protected addLabel(row: BoardRow): string {
    return row.story
      ? this.transloco.translate('board.create.addToStory', { id: this.storyLabel(row.story) })
      : this.transloco.translate(`board.create.add${row.type}`);
  }

  protected addTask(row: BoardRow): void {
    if (row.story) {
      this.createTask(row.story, null);
    } else if (row.type !== 'STORY') {
      this.createTask(null, row.type);
    }
  }

  protected target(row: BoardRow, column: BoardColumn): CellTarget {
    return {
      row: row.key,
      column: column.id,
      state: column.category,
      ...(row.story ? { storyId: row.story.id } : { lane: row.type as SprintTaskType }),
      storyDone: row.story?.state === 'DONE',
    };
  }

  protected retry(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, true);
    }
  }

  protected refresh(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, false);
    }
  }

  /** The chosen entry leaves the page with the menu: the focus goes back to the switcher. */
  protected pickSprint(sprint: Sprint): void {
    this.sprintMenuOpen.set(false);
    this.sprintSwitch()?.nativeElement.focus({ preventScroll: true });
    const projectId = this.projectId();
    if (projectId === null || sprint.id === this.selectedSprintId()) {
      return;
    }
    this.closeDrawers();
    this.showSprint(projectId, sprint.id);
  }

  /** The address names the sprint on screen, so it can be shared or reloaded as it is. */
  private showSprintInUrl(sprint: Sprint | null | undefined): void {
    this.query.update({ sprint: sprint?.ref ?? null });
  }

  private showSprint(projectId: number, id: number): void {
    // Cancelled first: the events it held are applied to the lists of the sprint they were for.
    this.boardLoad.unsubscribe();
    this.select(null, null);
    this.selectedSprintId.set(id);
    this.showSprintInUrl(this.sprints().find((sprint) => sprint.id === id));
    this.loading.set(true);
    this.boardLoad = this.live.during(this.loadBoard(projectId, id)).subscribe({
      next: () => this.boardLoaded(),
      error: (error: unknown) => this.loadFailed(error),
    });
  }

  protected openStory(story: Story, tab: StoryTab = 'details'): void {
    this.storyTab.set(tab);
    this.select(story.id, null);
    this.storyLink.open(story.id);
    this.taskLink.close();
  }

  protected openTask(task: Task): void {
    this.select(null, task.id);
    this.taskLink.open(task.id);
    this.storyLink.close();
  }

  protected closeDrawers(): void {
    this.select(null, null);
    this.storyLink.close();
    this.taskLink.close();
  }

  /** The details panel shows at most one item: a story or a task. */
  private select(storyId: number | null, taskId: number | null): void {
    this.selectedStoryId.set(storyId);
    this.selectedTaskId.set(taskId);
    if (storyId === null && taskId === null) {
      this.detailFocus.set(false);
    }
  }

  protected storyNeighbour(step: -1 | 1): Story | null {
    return neighbourOf([this.stories()], this.selectedStoryId(), step);
  }

  /** Tasks follow the board reading order: row by row, then column by column. */
  protected taskNeighbour(step: -1 | 1): Task | null {
    const rows = this.rows().map((row) =>
      this.columns().flatMap((column) => row.cells[column.id] ?? []),
    );
    return neighbourOf(rows, this.selectedTaskId(), step);
  }

  protected openStoryNeighbour(step: -1 | 1): void {
    const story = this.storyNeighbour(step);
    const detail = this.storyDetail();
    if (story && detail) {
      detail.confirmDiscard().subscribe(() => this.openStory(story));
    }
  }

  protected openTaskNeighbour(step: -1 | 1): void {
    const task = this.taskNeighbour(step);
    const detail = this.taskDetail();
    if (task && detail) {
      detail.confirmDiscard().subscribe(() => this.openTask(task));
    }
  }

  /**
   * An action of a card's menu; the panel showing the task closes once the task is gone. The menu
   * button that had the focus may go with its card: the focus moves to a neighbour then.
   */
  protected runCommand(task: Task, command: TaskCommand): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    this.commands.run(command, projectId, task).subscribe((outcome) => {
      if (outcome.ok) {
        this.keepFocus(task);
      }
      if (outcome.gone && this.selectedTaskId() === task.id) {
        this.onDeleted();
      } else {
        this.refresh();
      }
    });
  }

  /**
   * The panel's task left the board (deleted, turned into a story, moved under a story of another
   * sprint): the focus goes where its card was, as after the same action from the card's menu.
   */
  protected onTaskGone(): void {
    const task = this.tasks().find((candidate) => candidate.id === this.selectedTaskId());
    if (task) {
      this.keepFocus(task);
    }
    this.onDeleted();
  }

  /** A deleted item leaves no history entry to come back to. */
  protected onDeleted(): void {
    this.select(null, null);
    this.storyLink.drop();
    this.taskLink.drop();
    this.refresh();
  }

  /** Legacy "Copy from previous sprint" of the Recurrent lane. */
  protected copyRecurrent(): void {
    const projectId = this.projectId();
    const sprint = this.sprint();
    if (projectId === null || !sprint) {
      return;
    }
    this.taskApi.copyRecurrent(projectId, sprint.id).subscribe({
      next: (copies) => {
        this.announce('board.copiedRecurrent', { count: String(copies.length) });
        this.refresh();
      },
      error: (error: unknown) => {
        const message = errorMessage(this.transloco, apiError(error));
        this.announcement.set(message);
        this.notifications.open(message, { appearance: 'negative' }).subscribe();
      },
    });
  }

  protected createTask(story: Story | null, type: SprintTaskType | null): void {
    const projectId = this.projectId();
    const sprint = this.sprint();
    if (projectId === null || !sprint) {
      return;
    }
    openTaskCreateDialog(
      this.dialogs,
      this.transloco,
      this.transloco.translate(story ? 'board.create.storyTitle' : `board.create.${type}Title`, {
        id: story ? this.storyLabel(story) : '',
      }),
      { projectId, sprintId: sprint.id, storyId: story?.id ?? null, type },
    ).subscribe((task) => {
      this.announce('board.created', { ref: this.commands.reference(task) });
      this.refresh();
    });
  }

  protected onDrop(event: CdkDragDrop<CellTarget, CellTarget, Task>): void {
    this.applyDrop(
      event.item.data,
      event.previousContainer.data,
      event.container.data,
      event.currentIndex,
    );
  }

  protected moveTask(task: Task, column: BoardColumn): void {
    const from = this.cellOf(task);
    if (!from) {
      return;
    }
    const row = this.rows().find((candidate) => candidate.key === from.row);
    if (!row) {
      return;
    }
    this.keepFocus(task);
    this.applyDrop(task, from, this.target(row, column), row.cells[column.id].length, false);
  }

  /** Keyboard move to another story row or lane, keeping the task's column. */
  protected moveTaskToRow(task: Task, target: RowTarget): void {
    const from = this.cellOf(task);
    const row = this.rows().find((candidate) => candidate.key === target.key);
    const column = this.columnOf(task);
    if (!from || !row || !column) {
      return;
    }
    this.keepFocus(task, row.key);
    this.applyDrop(task, from, this.target(row, column), row.cells[column.id].length, false);
  }

  protected shiftTask(task: Task, direction: -1 | 1): void {
    const at = this.cellOf(task);
    if (!at) {
      return;
    }
    const cell = this.rows().find((candidate) => candidate.key === at.row)?.cells[at.column] ?? [];
    const target = neighbourIndex(
      cell.findIndex((candidate) => candidate.id === task.id),
      direction,
      cell.length,
    );
    if (target !== null) {
      this.keepFocus(task);
      this.applyDrop(task, at, at, target);
    }
  }

  protected runStoryAction(story: Story, action: BoardStoryAction): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    const id = this.storyLabel(story);
    switch (action) {
      case 'done':
        return this.markStory(story, true);
      case 'undone':
        return this.markStory(story, false);
      case 'shiftToNext':
        return this.run(this.storyApi.shiftToNext(projectId, story.id), 'backlog.detail.shifted', {
          id,
        });
      case 'unplan':
        confirmStoryUnplan(this.dialogs, this.transloco, story, id).subscribe(() =>
          this.run(this.storyApi.unplan(projectId, story.id), 'planning.story.unplanned', { id }),
        );
        return;
      case 'copy':
        this.storyApi.copy(projectId, story.id).subscribe({
          next: (copy) => this.announce('backlog.detail.copied', { name: copy.name }),
          error: (error: unknown) => this.fail(error),
        });
        return;
      case 'copyPermalink':
        copyStoryPermalink(this.host.nativeElement.ownerDocument, story.ref).then(
          () => this.announce('backlog.detail.permalinkCopied'),
          () => this.failWith(this.transloco.translate('backlog.detail.permalinkFailed')),
        );
        return;
    }
  }

  protected markStory(story: Story, done: boolean): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    const id = this.storyLabel(story);
    if (!done) {
      this.run(this.storyApi.undone(projectId, story.id), 'board.story.markedUndone', { id });
      return;
    }
    confirmStoryDone(this.dialogs, this.transloco, story, id).subscribe(() =>
      this.run(this.storyApi.done(projectId, story.id), 'board.story.markedDone', { id }),
    );
  }

  private cellOf(task: Task): CellTarget | null {
    const column = this.columnOf(task);
    const row = this.rows().find((candidate) => candidate.key === rowKeyOf(task));
    return column && row ? this.target(row, column) : null;
  }

  /**
   * After the reload the card may be gone from the view (a refused move, or a move into a folded
   * Done cell): the focus then goes to a neighbour in its cell, then to the "show done" button of
   * the cell, instead of falling to the body.
   */
  private keepFocus(task: Task, targetRow = rowKeyOf(task)): void {
    const column = this.columnOf(task);
    const cell =
      (column && this.rows().find((row) => row.key === rowKeyOf(task))?.cells[column.id]) || [];
    const at = cell.findIndex((candidate) => candidate.id === task.id);
    const neighbours = [cell[at + 1], cell[at - 1]].filter((other) => other !== undefined);
    const story = this.stories().find((candidate) => candidate.id === task.storyId);
    this.pendingFocus = [
      `kn-task-card-${task.uid}-menu`,
      `kn-task-card-${task.uid}-open`,
      ...neighbours.map((other) => `kn-task-card-${other.uid}-open`),
      `kn-board-cell-${targetRow}-show-done`,
      `kn-board-cell-${rowKeyOf(task)}-show-done`,
      ...(story ? [`kn-board-story-${story.uid}-open`] : []),
    ];
  }

  private applyDrop(
    task: Task,
    from: CellTarget,
    to: CellTarget,
    index: number,
    withRank = true,
  ): void {
    const projectId = this.projectId();
    const action = dropTaskAction(this.actionsOf(task), from, to, index);
    if (projectId === null || !action) {
      return;
    }
    if (action.type === 'rank') {
      const cell = this.rows().find((row) => row.key === from.row)?.cells[from.column] ?? [];
      const at = cell.findIndex((candidate) => candidate.id === task.id);
      if (at < 0 || at === index) {
        return;
      }
      this.tasks.update((all) => applyRanks(all, moveItem(cell, at, index)));
      this.run(this.taskApi.rank(projectId, task.id, action.rank), 'board.task.reordered', {
        ref: this.commands.reference(task),
        position: String(action.rank),
      });
      return;
    }
    const before = this.tasks();
    this.tasks.update((all) => applyMove(all, task, action));
    const row = action.type === 'relocate' ? this.rowLabel(to) : null;
    const state = columnDisplayName(
      this.transloco,
      this.columns().find((column) => column.id === action.column)?.name ?? action.state,
    );
    this.run(
      this.taskApi.setState(
        projectId,
        task.id,
        action.state,
        withRank ? action.rank : undefined,
        action.column,
        action.type === 'relocate' ? { storyId: action.storyId, type: action.lane } : {},
      ),
      row ? 'board.task.movedToRow' : 'board.task.moved',
      { ref: this.commands.reference(task), state, ...(row ? { row } : {}) },
      () => this.tasks.set(before),
    );
  }

  private rowLabel(target: CellTarget): string {
    const story = target.storyId === undefined ? null : this.storyById().get(target.storyId);
    return story
      ? this.storyLabel(story)
      : this.transloco.translate(`board.rows.${target.lane ?? 'URGENT'}`);
  }

  private run(
    call: Observable<unknown>,
    messageKey: string,
    params?: Record<string, string>,
    rollback?: () => void,
  ) {
    call.subscribe({
      next: () => {
        this.announce(messageKey, params);
        this.refresh();
      },
      error: (error: unknown) => {
        this.fail(error);
        rollback?.();
        this.refresh();
      },
    });
  }

  private fail(error: unknown): void {
    this.failWith(errorMessage(this.transloco, apiError(error)));
  }

  private failWith(message: string): void {
    this.announcement.set(message);
    this.notifications.open(message, { appearance: 'negative' }).subscribe();
  }

  private announce(key: string, params?: Record<string, string>): void {
    const message = this.transloco.translate(key, params);
    this.announcement.set(message);
    this.notifications.open(message, { appearance: 'positive' }).subscribe();
  }

  private load(projectId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
    }
    this.failed.set(false);
    this.boardLoad.unsubscribe();
    const read = forkJoin({
      sprints: this.sprintApi.list(projectId),
      releases: this.releaseApi.list(projectId),
    }).pipe(
      switchMap(({ sprints, releases }) => {
        this.releases.set(releases);
        const ordered = [...sprints].sort(bySprintStart);
        this.sprints.set(ordered);
        // `?sprint=S7` opens the board on a sprint (the planning menu's "Task board" link).
        const linked = this.route.snapshot.queryParamMap.get('sprint');
        const wanted = this.selectedSprintId();
        const current = ordered.find((sprint) =>
          wanted === null ? hasRef(sprint, linked) : sprint.id === wanted,
        );
        const chosen = current ?? defaultBoardSprint(ordered);
        this.selectedSprintId.set(chosen?.id ?? null);
        this.showSprintInUrl(chosen);
        if (!chosen) {
          this.stories.set([]);
          this.tasks.set([]);
          return of(null);
        }
        return this.loadBoard(projectId, chosen.id);
      }),
    );
    this.boardLoad = this.live.during(read).subscribe({
      next: () => this.boardLoaded(),
      error: (error: unknown) => this.loadFailed(error),
    });
  }

  /** A change made elsewhere (push.md R.4): the shown sprint's lists follow it. */
  private applyEvent(event: KanopEvent): void {
    const sprintId = this.selectedSprintId();
    const inSprint = (item: { sprintId: number | null }) =>
      sprintId !== null && item.sprintId === sprintId;
    const openTask = this.tasks().find((task) => task.id === this.selectedTaskId());
    switch (event.entity) {
      case 'task':
        this.tasks.update((tasks) => applyChange(tasks, event, { belongs: inSprint }));
        break;
      case 'story':
        this.stories.update((stories) =>
          applyChange(stories, event, { belongs: inSprint, order: byRank }),
        );
        if (event.item === null) {
          // The database deletes the story's tasks with it, which sends no task event (R.2).
          this.tasks.update((tasks) =>
            tasks.some((task) => task.storyId === event.id)
              ? tasks.filter((task) => task.storyId !== event.id)
              : tasks,
          );
        }
        break;
      case 'sprint':
        this.sprints.update((sprints) => applyChange(sprints, event, { order: bySprintStart }));
        // The shown sprint is gone, or the first one came: the board picks its sprint again.
        if (
          sprintId === null
            ? event.change === 'created'
            : event.id === sprintId && event.item === null
        ) {
          this.refresh();
        }
        break;
      case 'release':
        this.releases.update((releases) => applyChange(releases, event, { order: byOrderNumber }));
        break;
      case 'feature':
        this.features.update((features) => applyChange(features, event));
        break;
      case 'boardColumn':
        this.columns.update((columns) =>
          applyChange(columns, event, {
            belongs: (column) => column.board === 'SCRUM',
            order: byPosition,
          }),
        );
        break;
    }
    if (openTask) {
      this.closeTaskOffBoard(openTask, event);
    }
  }

  /**
   * The open task is no longer on the board: its panel needs the sprint scope, so it closes, with
   * a notice. Its own deletion is left to the panel, which closes with its notice.
   */
  private closeTaskOffBoard(task: Task, event: KanopEvent): void {
    const ownDeletion = event.entity === 'task' && event.id === task.id && event.item === null;
    if (ownDeletion || this.tasks().some((candidate) => candidate.id === task.id)) {
      return;
    }
    this.select(null, null);
    this.taskLink.drop();
    const message =
      event.entity === 'story'
        ? this.transloco.translate('live.deleted', {
            item: referenceOf(null, this.pkey(), 'TASK', task.uid),
          })
        : this.transloco.translate('board.live.taskLeft', { ref: this.commands.reference(task) });
    this.notifications.open(message, { appearance: 'info' }).subscribe();
  }

  private boardLoaded(): void {
    this.loading.set(false);
    this.loaded.set(true);
  }

  private loadBoard(projectId: number, sprintId: number): Observable<unknown> {
    return forkJoin({
      columns: this.columnApi.list(projectId, 'SCRUM'),
      sprint: this.sprintApi.get(projectId, sprintId),
      stories: this.storyApi.list(projectId, { sprintId }),
      tasks: this.taskApi.listBySprint(projectId, sprintId),
      features: this.featureApi.list(projectId),
    }).pipe(
      map(({ columns, sprint, stories, tasks, features }) => {
        if (this.selectedSprintId() === sprintId) {
          this.columns.set(columns);
          this.sprints.update((all) => all.map((s) => (s.id === sprint.id ? sprint : s)));
          this.stories.set(stories);
          this.tasks.set(tasks);
          this.features.set(features);
          if (this.pendingFocus.length > 0) {
            restoreFocus(this.injector, this.host.nativeElement, this.pendingFocus);
            this.pendingFocus = [];
          }
        }
      }),
    );
  }

  private loadFailed(error: unknown): void {
    this.located = null;
    this.loading.set(false);
    this.failed.set(true);
    this.failureCode.set(apiError(error).code);
  }
}

function linkKey(param: string, id: number | null): string | null {
  return id === null ? null : `${param}:${id}`;
}
