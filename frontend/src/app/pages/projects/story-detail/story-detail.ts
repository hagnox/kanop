// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  afterNextRender,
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
  WritableSignal,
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
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiSelect,
  TuiSkeleton,
  TuiTabs,
  TuiTextarea,
  TuiTooltip,
} from '@taiga-ui/kit';
import { Observable, catchError, finalize, forkJoin, of, startWith, switchMap } from 'rxjs';
import { TuiBlockStatus, TuiForm } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { StoryApi } from '../../../core/backlog/story-api';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { pluralKey } from '../../../core/i18n/plural';
import {
  StoryActions,
  StoryMenu,
  StoryMenuAction,
  StoryMenuItem,
  STORY_MENU_ITEMS,
  storyMenu,
} from '../../../core/backlog/story-actions';
import { confirmAction } from '../../../core/confirm';
import { storyPlanActions } from '../../../core/planning/planning-rules';
import { formatRange } from '../../../core/planning/format';
import { SprintApi } from '../../../core/planning/sprint-api';
import { ReleaseApi } from '../../../core/planning/release-api';
import { groupSprintsByRelease } from '../../../core/planning/sprint-groups';
import { restoreFocus } from '../../../core/focus';
import { revealThen } from '../../../core/layout/reveal';
import { validationMessage } from '../../../core/form-error';
import { ProjectContext } from '../../../core/project/project-context';
import { ownColor } from '../../../core/color/own-color';
import {
  FIBONACCI_VALUES,
  Feature,
  STORY_TYPES,
  Story,
  StoryRequest,
  StoryType,
} from '../../../model/backlog';
import { Release, Sprint } from '../../../model/planning';
import { AcceptanceTests } from '../acceptance-tests/acceptance-tests';
import { ActorField, focusAtEnd } from '../../../shared/actor-field/actor-field';
import { ColorPicker, optionalColorControl } from '../../../shared/color-picker/color-picker';
import { Attachments } from '../../../shared/attachments/attachments';
import { OwnColorMark } from '../../../shared/own-color-mark/own-color-mark';
import { CommentThread } from '../../../shared/comment-thread/comment-thread';
import { StoryFollow } from '../story-follow/story-follow';
import { StoryTasks } from '../story-tasks/story-tasks';
import { DetailsPanel } from '../../../shared/details-panel/details-panel';
import { TagField } from '../../../shared/tag-field/tag-field';
import { DevLinks } from '../../../shared/dev-links/dev-links';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmRepository } from '../../../model/scm';
import { StoryBranches } from '../story-branches/story-branches';
import { PokerPanel } from '../poker-panel/poker-panel';
import { PLANNING_POKER_APP } from '../../../model/poker';
import { ItemHistory } from '../../../shared/item-history/item-history';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { discardGuardOptions } from '../../../core/discard-guard';
import { StorySplitData, StorySplitDialog } from '../story-split-dialog/story-split-dialog';
import { WorkflowBar, WorkflowStep } from '../../../shared/workflow-bar/workflow-bar';
import { ProjectType, UserSummary } from '../../../model/project';
import { Task } from '../../../model/task';
import { userName } from '../../../model/user';
import { escapeClosesPanel } from '../../../core/details/escape-closes-panel';
import { returnFocusOnClose } from '../../../core/details/return-focus';
import { closeWhenSettled } from '../../../core/details/close-when-settled';
import { followItem } from '../../../core/events/live-item';
import { neighbourOf } from '../../../core/details/neighbour';
import { TaskScope } from '../../../core/board/task-rules';
import { TaskDetail, TaskTab } from '../task-detail/task-detail';
import { confirmStoryDone } from '../../../core/backlog/story-done';
import { confirmStoryUnplan, copyStoryPermalink } from '../../../core/backlog/story-menu-actions';
import { BelowHeader } from '../../../shared/below-header/below-header';
import { TabCount } from '../../../shared/tab-count/tab-count';
import { DetailsTab } from '../../../shared/details-tab/details-tab';
import { DocBacklinks } from '../../../shared/doc-backlinks/doc-backlinks';
import { SprintGroupList } from '../../../shared/sprint-group-list/sprint-group-list';
import { RemoteChangeNotice } from '../../../shared/remote-change-notice/remote-change-notice';

type Field = 'name' | 'description' | 'notes' | 'businessValue' | 'color';

/** Story details tabs, in legacy order. */
export const STORY_TABS = [
  'details',
  'comments',
  'attachments',
  'tests',
  'tasks',
  'history',
  'development',
  'docs',
  'poker',
] as const;
export type StoryTab = (typeof STORY_TABS)[number];

/** Test ids of the details menu entries and shortcut (labels and icons are shared). */
const ACTION_TEST_IDS: Record<StoryMenuAction, string> = {
  accept: 'kn-story-detail-accept-button',
  turnIntoFeature: 'kn-story-detail-turn-feature-button',
  turnIntoTask: 'kn-story-detail-turn-task-button',
  split: 'kn-story-detail-split-button',
  copy: 'kn-story-detail-copy-button',
  returnToSandbox: 'kn-story-detail-return-button',
  shiftToNext: 'kn-story-detail-shift-button',
  done: 'kn-story-detail-done-button',
  undone: 'kn-story-detail-undone-button',
  moveToTop: 'kn-story-detail-top-button',
  copyPermalink: 'kn-story-detail-permalink-button',
  plan: 'kn-story-detail-plan-button',
  estimate: 'kn-story-detail-estimate-action-button',
  unplan: 'kn-story-detail-unplan-button',
  delete: 'kn-story-detail-delete-button',
  generateTasks: 'kn-story-detail-generate-tasks-button',
  createBranches: 'kn-story-detail-create-branches-button',
  planningPoker: 'kn-story-detail-poker-button',
};

const ACTION_INFO = Object.fromEntries(
  Object.entries(ACTION_TEST_IDS).map(([action, testId]) => [
    action,
    { ...STORY_MENU_ITEMS[action as StoryMenuAction], testId },
  ]),
) as Record<StoryMenuAction, StoryMenuItem & { testId: string }>;

const STORY_STEPS: readonly WorkflowStep[] = (
  ['SUGGESTED', 'ACCEPTED', 'ESTIMATED', 'PLANNED', 'IN_PROGRESS', 'DONE'] as const
).map((state) => ({ state, labelKey: `backlog.state.${state}` }));
const KANBAN_STORY_STEPS = STORY_STEPS.filter((step) => step.state !== 'PLANNED');

/** The story fields of the details form, as the form holds them. */
function storyFormValue(story: Story) {
  return {
    name: story.name,
    description: story.description ?? '',
    notes: story.notes ?? '',
    type: story.type,
    featureId: story.featureId,
    dependsOnId: story.dependsOnId,
    businessValue: story.businessValue ?? 0,
    origin: story.origin ?? '',
    affectVersion: story.affectVersion ?? '',
    color: story.color ?? '',
    tags: story.tags ?? [],
    actorIds: story.actorIds ?? [],
  };
}

/** The story workflow of a project type: a Kanban story is never planned in a sprint. */
export function storyWorkflowSteps(type: ProjectType): readonly WorkflowStep[] {
  return type === 'KANBAN' ? KANBAN_STORY_STEPS : STORY_STEPS;
}

@Component({
  imports: [
    ActorField,
    Attachments,
    ColorPicker,
    OwnColorMark,
    AcceptanceTests,
    PokerPanel,
    BelowHeader,
    CommentThread,
    DetailsTab,
    DocBacklinks,
    DetailsPanel,
    FormsModule,
    ReactiveFormsModule,
    StoryFollow,
    StoryTasks,
    TaskDetail,
    DevLinks,
    ItemHistory,
    StoryBranches,
    SprintGroupList,
    LocalizedNumberPipe,
    RemoteChangeNotice,
    TagField,
    TranslocoPipe,
    TabCount,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiDataList,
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
    TuiNotification,
    TuiSelect,
    TuiSkeleton,
    TuiTabs,
    TuiTextarea,
    TuiTooltip,
    WorkflowBar,
  ],
  selector: 'kn-story-detail',
  styleUrl: './story-detail.scss',
  templateUrl: './story-detail.html',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class StoryDetail {
  private readonly api = inject(StoryApi);
  private readonly sprintApi = inject(SprintApi);
  private readonly releaseApi = inject(ReleaseApi);
  private readonly scmApi = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  /** An already fetched copy of the story, used instead of a first request when ids match. */
  readonly initialStory = input<Story | null>(null);
  readonly pkey = input.required<string>();
  readonly features = input<Feature[]>([]);
  readonly candidates = input<Story[]>([]);
  /** Test ids to focus on close when the trigger is gone and no element carries its test id. */
  readonly returnFocus = input<string[]>([]);
  readonly tab = model<StoryTab>('details');
  /** Task shown in place of the story, for a page that keeps it in its URL. */
  readonly taskId = input<number | null>(null);
  /** The task the user opened from the Tasks tab, or null once it is closed again. */
  readonly taskIdChange = output<number | null>();
  readonly taskTab = model<TaskTab>('details');
  readonly focus = model(false);
  readonly hasPrevious = input(false);
  readonly hasNext = input(false);
  readonly previous = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();
  readonly changed = output<void>();
  readonly deleted = output<void>();

  protected readonly story = signal<Story | null>(null);
  protected readonly ownColor = computed(() => ownColor(this.story()?.color));
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly saving = signal(false);
  protected readonly requestClose = closeWhenSettled(
    computed(() => this.busy() || this.saving()),
    () => this.confirmDiscard(),
    () => this.closed.emit(),
  );
  protected readonly submitted = signal(false);
  protected readonly effortDraft = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];
  private readonly sprint = signal<Sprint | null>(null);
  private readonly comments = viewChild(CommentThread);
  private readonly follow = viewChild(StoryFollow);
  private readonly storyTasks = viewChild(StoryTasks);
  private readonly taskDetail = viewChild(TaskDetail);
  private readonly storyBranches = viewChild(StoryBranches);
  protected readonly devLinks = viewChild(DevLinks);
  private readonly descriptionInput =
    viewChild<ElementRef<HTMLTextAreaElement>>('descriptionInput');
  /** Linked repositories, read for the team only: they are the ones who may create branches. */
  private readonly repositories = signal<ScmRepository[]>([]);

  /** A task opened from the Tasks tab replaces the story in the panel until it is closed. */
  protected readonly openedTaskId = signal<number | null>(null);
  private commentCount: number | null = null;
  private readonly commentTotal = signal(0);
  protected readonly docsTotal = signal(0);
  /** The story's count until the panel has read the list, then the panel's. */
  protected readonly attachmentTotal = linkedSignal(() => this.story()?.attachmentCount ?? 0);

  /** The planning poker tab shows while the app is active, to the Scrum Team only. */
  protected readonly pokerVisible = computed(
    () => this.context.isAppActive(PLANNING_POKER_APP) && this.context.inScrumTeam(),
  );
  protected readonly tabs = computed(() =>
    STORY_TABS.filter((tab) => tab !== 'poker' || this.pokerVisible()),
  );
  /** The tab shown: one the user cannot see (a link, the app switched off) falls back to Details. */
  protected readonly shownTab = computed(() =>
    this.tabs().includes(this.tab()) ? this.tab() : 'details',
  );
  protected readonly tabIndex = computed(() => this.tabs().indexOf(this.shownTab()));

  protected readonly types = STORY_TYPES;
  protected readonly pokerValues = FIBONACCI_VALUES;
  protected readonly fibonacci = computed(
    () => this.context.project()?.planningPoker !== 'INTEGER',
  );
  protected readonly actions = computed(() => {
    const story = this.story();
    return story ? this.actionsFor(story) : null;
  });
  /** The story's own sprint, once loaded. */
  protected readonly currentSprint = computed(() => {
    const sprint = this.sprint();
    return sprint && sprint.id === this.story()?.sprintId ? sprint : null;
  });
  protected readonly canUnplan = computed(() => {
    const story = this.story();
    const sprint = this.currentSprint();
    return (
      !!story &&
      sprint !== null &&
      storyPlanActions(story, sprint, this.context.canPlanStories()).unplan
    );
  });
  protected readonly planActions = computed(() => {
    const story = this.story();
    return story
      ? storyPlanActions(story, this.currentSprint(), this.context.canPlanStories())
      : null;
  });
  /** Legacy menu order; the shortcut button is the next workflow move (see `storyMenu`). */
  protected readonly menu = computed<StoryMenu>(() => {
    const story = this.story();
    const actions = this.actions();
    const plan = this.planActions();
    if (!story || !actions || !plan) {
      return { primary: null, menu: [] };
    }
    const available: [StoryMenuAction, boolean][] = [
      ['accept', actions.accept],
      ['turnIntoFeature', actions.turnInto],
      ['turnIntoTask', actions.turnInto],
      ['done', plan.done],
      ['undone', plan.undone],
      ['shiftToNext', this.canUnplan()],
      ['plan', this.canPlanSprint() && story.state === 'ESTIMATED'],
      ['estimate', actions.estimate],
      ['moveToTop', actions.moveToTop || this.canUnplan()],
      ['split', actions.split],
      ['copy', actions.copy],
      ['copyPermalink', true],
      ['unplan', this.canUnplan()],
      ['returnToSandbox', actions.returnToSandbox],
      ['delete', actions.delete],
      ['generateTasks', this.canCreateTasks()],
      ['createBranches', this.canCreateBranches()],
      ['planningPoker', this.pokerVisible()],
    ];
    return storyMenu(new Set(available.filter(([, allowed]) => allowed).map(([action]) => action)));
  });
  protected readonly actionInfo = ACTION_INFO;
  protected readonly storySteps = computed(() => storyWorkflowSteps(this.context.type()));
  /** State of the story's sprint when it is loaded (planning rights), else unknown (null). */
  protected readonly sprintState = computed(() => this.currentSprint()?.state ?? null);
  protected readonly canCreateTasks = computed(() => {
    const story = this.story();
    return !!story && this.context.canCreateStoryTask(this.sprintState(), story.state);
  });
  protected readonly taskScope = computed<TaskScope>(() => ({
    sprintState: this.sprintState(),
    storyState: this.story()?.state ?? null,
  }));
  /** Same rule as task creation on the server: the team, not on an archived project. */
  protected readonly canCreateBranches = computed(
    () =>
      this.context.canTeamWrite() &&
      !this.context.project()?.archived &&
      this.repositories().length > 0,
  );
  protected readonly menuOpen = signal(false);
  protected readonly canEdit = computed(() => this.actions()?.edit ?? false);
  protected readonly readOnlyReason = computed(() => {
    if (this.context.project()?.archived && !this.context.canWrite()) {
      return 'common.archivedReadOnly';
    }
    return this.story()?.state === 'DONE' && this.context.isProductOwner()
      ? 'backlog.detail.readOnlyDone'
      : 'backlog.detail.readOnly';
  });
  protected readonly canManageTests = this.context.canManageAcceptanceTests;
  protected readonly featureIds = computed(() => this.features().map((feature) => feature.id));
  protected readonly dependsIds = computed(() =>
    this.candidates()
      .filter((story) => story.id !== this.storyId())
      .map((story) => story.id),
  );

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
    type: new FormControl<StoryType>('USER_STORY', { nonNullable: true }),
    featureId: new FormControl<number | null>(null),
    dependsOnId: new FormControl<number | null>(null),
    businessValue: new FormControl<number | null>(0, [Validators.min(0)]),
    origin: new FormControl('', { nonNullable: true }),
    affectVersion: new FormControl('', { nonNullable: true }),
    color: optionalColorControl(),
    tags: new FormControl<string[]>([], { nonNullable: true }),
    actorIds: new FormControl<number[]>([], { nonNullable: true }),
  });
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  /** Changes of others: the story, its form kept while edited, its deletion closing the panel. */
  protected readonly live = followItem<Story>({
    entity: 'story',
    projectId: () => this.projectId(),
    id: () => this.storyId(),
    current: () => this.story(),
    dirty: () => this.formDirty() || this.effortPicked() || this.sprintPicked(),
    // Only what is being edited: a change of another field is shown without a notice.
    edited: (story) => ({
      form: this.formDirty() ? storyFormValue(story) : null,
      effort: this.effortPicked() ? story.effort : null,
      sprint: this.sprintPicked() ? story.sprintId : null,
    }),
    apply: (story) => this.apply(story),
    show: (story) => this.show(story),
    read: (projectId, id) => this.api.get(projectId, id),
    label: (story) => this.label(story),
    removed: () => this.deleted.emit(),
  });

  protected readonly nameError = computed(() => this.error('name'));
  protected readonly descriptionError = computed(() => this.error('description'));
  protected readonly notesError = computed(() => this.error('notes'));
  protected readonly colorError = computed(() => this.error('color'));

  protected readonly typeLabel = (type: StoryType): string =>
    this.transloco.translate(`backlog.type.${type}`);
  protected readonly featureLabel = (id: number): string =>
    this.features().find((feature) => feature.id === id)?.name ?? `#${id}`;
  protected readonly dependsLabel = (id: number): string => {
    const story = this.candidates().find((candidate) => candidate.id === id);
    return story ? `${this.pkey()}-${story.uid} ${story.name}` : `#${id}`;
  };
  protected readonly effortLabel = (value: number): string => String(value);
  protected readonly sprintDraft = signal<number | null>(null);
  protected readonly sprintOptions = signal<Sprint[]>([]);
  private readonly releases = signal<Pick<Release, 'id' | 'name'>[]>([]);
  private sprintOptionsLoaded = false;
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** Legacy "parent sprint": a story from Estimated to In progress can move to an open sprint. */
  protected readonly canPlanSprint = computed(() => {
    const story = this.story();
    return (
      !!story &&
      !this.context.isKanban() &&
      this.context.canPlanStories() &&
      (story.state === 'ESTIMATED' || story.state === 'PLANNED' || story.state === 'IN_PROGRESS')
    );
  });
  /** Open sprints by release, as legacy lists them (state and dates on each option). */
  protected readonly sprintGroups = computed(() =>
    groupSprintsByRelease(
      this.sprintOptions().filter((sprint) => sprint.state !== 'DONE'),
      this.releases(),
    ),
  );
  protected readonly sprintOptionLabel = computed(() => {
    const lang = this.lang();
    return (sprint: Sprint) =>
      this.transloco.translate('planning.sprints.title', { index: sprint.index }, lang);
  });
  /** Why a planner cannot pick a sprint yet (legacy `updateParentSprint`: estimated or later). */
  protected readonly sprintHint = computed(() => {
    const state = this.story()?.state;
    if (this.canPlanSprint() || !this.context.canPlanStories()) {
      return null;
    }
    switch (state) {
      case 'SUGGESTED':
        return 'backlog.detail.sprintHint.suggested';
      case 'ACCEPTED':
        return 'backlog.detail.sprintHint.accepted';
      case 'DONE':
        return 'backlog.detail.sprintHint.done';
      default:
        return null;
    }
  });
  protected readonly effortOpen = signal(false);
  protected readonly sprintOpen = signal(false);
  protected readonly sprintLabel = (id: number): string => {
    const sprint =
      this.sprintOptions().find((candidate) => candidate.id === id) ??
      (this.currentSprint()?.id === id ? this.currentSprint() : null);
    if (!sprint) {
      return `#${id}`;
    }
    const title = this.transloco.translate('planning.sprints.title', { index: sprint.index });
    return `${title} · ${formatRange(sprint.startDate, sprint.endDate, this.lang())}`;
  };

  constructor() {
    effect(() => {
      const id = this.storyId();
      untracked(() => {
        this.openedTaskId.set(this.taskId());
        const initial = this.initialStory();
        if (initial?.id === id) {
          this.commentCount = null;
          this.apply(initial);
        } else {
          this.load(id);
        }
      });
    });
    effect(() => {
      const id = this.taskId();
      untracked(() => this.openedTaskId.set(id));
    });
    effect(() => {
      const projectId = this.projectId();
      const team = this.context.canTeamWrite();
      untracked(() => this.loadRepositories(projectId, team));
    });
    returnFocusOnClose(() => this.returnFocus());
  }

  private loadRepositories(projectId: number, team: boolean): void {
    if (!team) {
      this.repositories.set([]);
      return;
    }
    this.scmApi
      .repositories(projectId)
      .pipe(catchError(() => of<ScmRepository[]>([])))
      .subscribe((repositories) => this.repositories.set(repositories));
  }

  protected submitOnEnter(event: Event): void {
    event.preventDefault();
    this.save();
  }

  protected onEscape(event: Event): void {
    const target = event.target as HTMLElement | null;
    // An opened task handles its own Escape (it closes back to the story).
    if (target?.closest('kn-task-detail')) {
      return;
    }
    if (escapeClosesPanel(event)) {
      this.requestClose();
    }
  }

  canClose(): boolean {
    const clean = !this.formDirty() && !this.effortPicked();
    return clean && !this.comments()?.dirty() && (this.taskDetail()?.canClose() ?? true);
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

  protected runAction(action: StoryMenuAction): void {
    switch (action) {
      case 'accept':
        return this.accept();
      case 'turnIntoFeature':
        return this.turnInto('feature');
      case 'turnIntoTask':
        return this.turnInto('task');
      case 'split':
        return this.split();
      case 'copy':
        return this.copy();
      case 'returnToSandbox':
        return this.returnToSandbox();
      case 'done':
        return this.markDone();
      case 'undone':
        return this.markInProgress();
      case 'moveToTop':
        return this.moveToTop();
      case 'copyPermalink':
        return this.copyPermalink();
      case 'shiftToNext':
        return this.shiftToNext();
      case 'plan':
        return this.openField('kn-story-detail-sprint-select', this.sprintOpen);
      case 'estimate':
        return this.fibonacci()
          ? this.openField('kn-story-detail-effort-select', this.effortOpen)
          : this.openField('kn-story-detail-effort-input', null);
      case 'unplan':
        return this.unplan();
      case 'delete':
        return this.remove();
      case 'generateTasks':
        return this.generateTasks();
      case 'createBranches':
        return this.createBranches();
      case 'planningPoker':
        return this.tab.set('poker');
    }
  }

  protected openTask(task: Task): void {
    this.taskTab.set('details');
    this.showTask(task.id);
  }

  private showTask(id: number | null): void {
    this.openedTaskId.set(id);
    this.taskIdChange.emit(id);
  }

  protected taskNeighbour(step: -1 | 1): Task | null {
    return neighbourOf([this.storyTasks()?.tasks() ?? []], this.openedTaskId(), step);
  }

  protected openTaskNeighbour(step: -1 | 1): void {
    const task = this.taskNeighbour(step);
    const detail = this.taskDetail();
    if (task && detail) {
      detail.confirmDiscard().subscribe(() => this.openTask(task));
    }
  }

  /** Back to the story's Tasks tab, on the row of the task that was open. */
  protected closeTask(): void {
    const task = this.storyTasks()
      ?.tasks()
      .find((candidate) => candidate.id === this.openedTaskId());
    this.showTask(null);
    restoreFocus(this.injector, this.host, [
      ...(task ? [`kn-story-task-${task.uid}-open`] : []),
      'kn-story-detail-tab-tasks',
    ]);
  }

  /**
   * The deleted row goes with the reload: the focus lands on the next task's link, else the
   * previous, once the list is re-read (the row it was on, and the task panel, are gone by then).
   */
  protected onTaskDeleted(): void {
    const tasks = this.storyTasks()?.tasks() ?? [];
    const index = tasks.findIndex((task) => task.id === this.openedTaskId());
    this.showTask(null);
    this.storyTasks()?.reload([
      ...[tasks[index + 1], tasks[index - 1]]
        .filter((task) => task !== undefined)
        .map((task) => `kn-story-task-${task.uid}-open`),
      'kn-story-detail-tab-tasks',
    ]);
    this.refreshCounters();
  }

  /** Tasks changed (added, moved, edited): the list and the story counters are re-read. */
  protected onTasksChanged(): void {
    this.storyTasks()?.reload();
    this.refreshCounters();
  }

  /** New task counts and remaining time, without resetting a story form being edited. */
  protected refreshCounters(): void {
    this.api.get(this.projectId(), this.storyId()).subscribe({
      next: (story) => {
        this.story.set(story);
        this.changed.emit();
      },
    });
  }

  /**
   * Legacy Plan and Estimate open a picker dialog; here they focus the Sprint or Effort field of
   * the Details tab and open its list (a free number effort only takes the focus). The list opens
   * once the field is scrolled clear of the sticky Save bar (an obscured field closes it).
   */
  private openField(testId: string, open: WritableSignal<boolean> | null): void {
    this.tab.set('details');
    afterNextRender(
      () => {
        const field = this.host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
        if (!field) {
          return;
        }
        field.focus({ preventScroll: true });
        const footer = this.host.querySelector<HTMLElement>(
          '[data-testid="kn-story-detail-actions"]',
        );
        revealThen(
          field.closest<HTMLElement>('tui-textfield') ?? field,
          footer?.getBoundingClientRect().height ?? 0,
          () => open?.set(true),
        );
      },
      { injector: this.injector },
    );
  }

  private generateTasks(): void {
    this.tab.set('tasks');
    afterNextRender(() => this.storyTasks()?.focusGenerate(), { injector: this.injector });
  }

  /** From the menu: the Development tab shows the outcome per repository. */
  private createBranches(): void {
    this.tab.set('development');
    afterNextRender(() => this.storyBranches()?.create(), { injector: this.injector });
  }

  protected creatorName(user: UserSummary): string {
    return userName(user);
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs()[index] ?? 'details');
  }

  protected tabCount(tab: StoryTab, story: Story): number {
    switch (tab) {
      case 'comments':
        return this.commentTotal();
      case 'attachments':
        return this.attachmentTotal();
      case 'tests':
        return story.acceptanceTestCount;
      case 'tasks':
        return story.taskCount;
      case 'docs':
        return this.docsTotal();
      default:
        return 0;
    }
  }

  protected label(story: Story): string {
    return `${this.pkey()}-${story.uid}`;
  }

  /**
   * A new comment makes its author a follower on the server, so the count is re-read. The page
   * reloads its stories too, which carry the comment count (board lane counters).
   */
  protected onCommentCount(count: number): void {
    if (this.commentCount !== null && count > this.commentCount) {
      this.follow()?.reload();
    }
    if (this.commentCount !== null && count !== this.commentCount) {
      this.changed.emit();
    }
    this.commentCount = count;
    this.commentTotal.set(count);
  }

  protected load(id = this.storyId()): void {
    this.commentCount = null;
    this.loading.set(true);
    this.notFound.set(false);
    this.failed.set(false);
    this.api.get(this.projectId(), id).subscribe({
      next: (story) => {
        this.apply(story);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (apiError(error).code === 'STORY_NOT_FOUND') {
          this.notFound.set(true);
        } else {
          this.failed.set(true);
        }
      },
    });
  }

  protected focusDescription(): void {
    focusAtEnd(this.descriptionInput()?.nativeElement);
  }

  protected save(): void {
    const thread = this.comments();
    if (thread?.editDirty()) {
      thread.confirmDiscardEdit().subscribe(() => this.save());
      return;
    }
    this.submitted.set(true);
    const story = this.story();
    if (!story || this.form.invalid || this.saving()) {
      return;
    }
    const value = this.form.getRawValue();
    const request: StoryRequest = {
      name: value.name,
      description: value.description,
      notes: value.notes,
      type: value.type,
      featureId: value.featureId,
      dependsOnId: value.dependsOnId,
      businessValue: value.businessValue ?? 0,
      origin: value.origin || null,
      affectVersion: value.affectVersion || null,
      color: value.color,
      tags: value.tags,
      actorIds: value.actorIds,
    };
    this.saving.set(true);
    this.api.update(this.projectId(), story.id, request).subscribe({
      next: (saved) => this.saved(saved),
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error);
      },
    });
  }

  /** Applies the saved story, keeping in the field an effort typed and not sent yet. */
  private saved(story: Story): void {
    const typed = this.effortPicked() ? this.effortDraft() : undefined;
    this.saving.set(false);
    this.apply(story);
    if (typed !== undefined) {
      this.effortDraft.set(typed);
    }
    this.changed.emit();
    this.success('backlog.detail.saved');
  }

  protected accept(): void {
    this.run(this.api.accept(this.projectId(), this.storyId()), 'backlog.detail.accepted', [
      'kn-story-detail-return-button',
      'kn-story-detail-accept-button',
    ]);
  }

  protected returnToSandbox(): void {
    this.run(
      this.api.returnToSandbox(this.projectId(), this.storyId()),
      'backlog.detail.returned',
      ['kn-story-detail-accept-button', 'kn-story-detail-return-button'],
    );
  }

  private shiftToNext(): void {
    const story = this.story();
    if (story) {
      this.run(
        this.api.shiftToNext(this.projectId(), story.id),
        'backlog.detail.shifted',
        ['kn-story-detail-actions-menu', 'kn-story-detail-heading'],
        { id: this.label(story) },
      );
    }
  }

  protected loadSprintOptions(): void {
    if (this.sprintOptionsLoaded || !this.canPlanSprint()) {
      return;
    }
    this.sprintOptionsLoaded = true;
    forkJoin({
      sprints: this.sprintApi.list(this.projectId()),
      releases: this.releaseApi.list(this.projectId()),
    }).subscribe({
      next: ({ sprints, releases }) => {
        this.releases.set(releases);
        this.sprintOptions.set(sprints);
      },
      error: () => (this.sprintOptionsLoaded = false),
    });
  }

  protected planIn(sprintId: number | null): void {
    const story = this.story();
    if (!story || sprintId === null || sprintId === story.sprintId) {
      return;
    }
    this.sprintDraft.set(sprintId);
    const sprint = this.sprintOptions().find((candidate) => candidate.id === sprintId);
    this.run(
      this.api.plan(this.projectId(), story.id, sprintId),
      'planning.story.planned',
      ['kn-story-detail-sprint-select'],
      {
        id: this.label(story),
        sprint: this.transloco.translate('planning.sprints.title', { index: sprint?.index ?? 0 }),
      },
    );
  }

  private markDone(): void {
    const story = this.story();
    if (!story) {
      return;
    }
    const run = () =>
      this.run(
        this.api.done(this.projectId(), story.id),
        'planning.story.markedDone',
        ['kn-story-detail-undone-button', 'kn-story-detail-actions-menu'],
        { id: this.label(story) },
      );
    confirmStoryDone(this.dialogs, this.transloco, story, this.label(story)).subscribe(run);
  }

  private markInProgress(): void {
    const story = this.story();
    if (story) {
      this.run(
        this.api.undone(this.projectId(), story.id),
        'planning.story.markedUndone',
        ['kn-story-detail-done-button', 'kn-story-detail-actions-menu'],
        { id: this.label(story) },
      );
    }
  }

  /** Rank 1 of the backlog, or of the sprint for a planned story; the story is read back. */
  private moveToTop(): void {
    const story = this.story();
    if (story) {
      this.run(
        this.api
          .rank(this.projectId(), story.id, 1)
          .pipe(switchMap(() => this.api.get(this.projectId(), story.id))),
        'backlog.detail.movedToTop',
        ['kn-story-detail-actions-menu'],
        { id: this.label(story) },
      );
    }
  }

  private copyPermalink(): void {
    const story = this.story();
    if (!story) {
      return;
    }
    copyStoryPermalink(this.host.ownerDocument, story.ref).then(
      () => this.success('backlog.detail.permalinkCopied'),
      () => this.failMessage('backlog.detail.permalinkFailed'),
    );
  }

  protected unplan(): void {
    const story = this.story();
    if (!story) {
      return;
    }
    const send = () =>
      this.run(
        this.api.unplan(this.projectId(), story.id),
        'planning.story.unplanned',
        [
          'kn-story-detail-return-button',
          'kn-story-detail-effort-select',
          'kn-story-detail-effort-input',
        ],
        { id: this.label(story) },
      );
    confirmStoryUnplan(this.dialogs, this.transloco, story, this.label(story)).subscribe(send);
  }

  /**
   * Saves an effort as soon as it is picked, like the sprint, and moves an accepted story to
   * estimated; `null` clears the estimate. Fields being edited keep their typed values.
   */
  protected estimate(effort: number | null): void {
    const story = this.story();
    if (!story || this.busy() || effort === story.effort) {
      return;
    }
    this.effortDraft.set(effort);
    this.busy.set(true);
    this.api.estimate(this.projectId(), story.id, effort).subscribe({
      next: (estimated) => {
        this.busy.set(false);
        if (this.formDirty() || this.sprintPicked()) {
          this.show(estimated);
        } else {
          this.apply(estimated);
        }
        this.changed.emit();
        if (effort === null) {
          // The clear button goes with the estimate.
          restoreFocus(this.injector, this.host, [
            'kn-story-detail-effort-select',
            'kn-story-detail-effort-input',
          ]);
          this.success('backlog.detail.estimateCleared');
        } else {
          this.success(pluralKey(this.transloco, 'backlog.detail.estimatedAs', effort), {
            effort: String(effort),
          });
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.effortDraft.set(this.story()?.effort ?? null);
        this.fail(error);
      },
    });
  }

  /** A typed effort is saved when the field is left or on Enter; an emptied field keeps the estimate. */
  protected commitEffort(event?: Event): void {
    // Enter would also submit the story form.
    event?.preventDefault();
    const draft = this.effortDraft();
    if (draft === null) {
      this.effortDraft.set(this.story()?.effort ?? null);
      return;
    }
    this.estimate(draft);
  }

  protected remove(): void {
    const story = this.story();
    if (!story) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'backlog.detail.confirmTitle',
      'backlog.detail.deleteConfirm',
      { name: this.label(story) },
      'common.delete',
      'primary-destructive',
    ).subscribe(() => {
      this.busy.set(true);
      this.api
        .delete(this.projectId(), story.id)
        .pipe(finalize(() => this.busy.set(false)))
        .subscribe({
          next: () => {
            this.success('backlog.detail.deleted');
            this.deleted.emit();
          },
          error: (error: unknown) => this.fail(error),
        });
    });
  }

  /** The story is replaced by the new item, so the panel closes like after a delete. */
  private turnInto(kind: 'feature' | 'task'): void {
    const story = this.story();
    if (!story) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      `backlog.detail.turnInto.${kind}Title`,
      `backlog.detail.turnInto.${kind}Confirm`,
      { name: this.label(story) },
      kind === 'feature' ? 'backlog.detail.turnIntoFeature' : 'backlog.detail.turnIntoTask',
    ).subscribe(() => {
      const call: Observable<unknown> =
        kind === 'feature'
          ? this.api.turnIntoFeature(this.projectId(), story.id)
          : this.api.turnIntoTask(this.projectId(), story.id);
      this.busy.set(true);
      call.pipe(finalize(() => this.busy.set(false))).subscribe({
        next: () => {
          this.success(`backlog.detail.turnInto.${kind}Done`, { name: story.name });
          this.deleted.emit();
        },
        error: (error: unknown) => this.fail(error),
      });
    });
  }

  private split(): void {
    const story = this.story();
    if (!story) {
      return;
    }
    this.confirmDiscard().subscribe(() =>
      this.dialogs
        .open<Story[]>(new PolymorpheusComponent(StorySplitDialog), {
          ...discardGuardOptions(this.dialogs, this.transloco),
          label: this.transloco.translate('backlog.split.title', { id: this.label(story) }),
          size: 'm',
          data: { projectId: this.projectId(), story } satisfies StorySplitData,
        })
        .subscribe((parts) => {
          this.load();
          this.changed.emit();
          this.success('backlog.split.done', { count: String(parts.length) });
        }),
    );
  }

  private copy(): void {
    this.busy.set(true);
    this.api
      .copy(this.projectId(), this.storyId())
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (copy) => {
          this.changed.emit();
          this.success('backlog.detail.copied', { name: copy.name });
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  protected refreshStory(): void {
    this.api.get(this.projectId(), this.storyId()).subscribe({
      next: (story) => {
        this.apply(story);
        this.changed.emit();
      },
    });
  }

  private apply(story: Story): void {
    this.live.settle();
    this.story.set(story);
    this.effortDraft.set(story.effort);
    this.sprintDraft.set(story.sprintId);
    this.form.reset(storyFormValue(story));
    this.submitted.set(false);
    this.loadSprint(story);
  }

  /** The new version, except what the user is editing: typed fields, a picked effort or sprint. */
  private show(story: Story): void {
    const effortPicked = this.effortPicked();
    const sprintPicked = this.sprintPicked();
    const formDirty = this.formDirty();
    this.story.set(story);
    if (!effortPicked) {
      this.effortDraft.set(story.effort);
    }
    if (!sprintPicked) {
      this.sprintDraft.set(story.sprintId);
    }
    if (!formDirty) {
      this.form.reset(storyFormValue(story));
    }
    this.loadSprint(story);
  }

  private formDirty(): boolean {
    return this.canEdit() && this.form.dirty;
  }

  /** An effort picked in the Estimate field and not sent yet. */
  private effortPicked(): boolean {
    return this.effortDraft() !== (this.story()?.effort ?? null);
  }

  /** A sprint picked whose planning is still on its way. */
  private sprintPicked(): boolean {
    return this.sprintDraft() !== (this.story()?.sprintId ?? null);
  }

  private loadSprint(story: Story): void {
    if (story.sprintId === null || this.context.isKanban()) {
      this.sprint.set(null);
      return;
    }
    if (this.sprint()?.id === story.sprintId) {
      return;
    }
    this.sprintApi.get(this.projectId(), story.sprintId).subscribe({
      next: (sprint) => this.sprint.set(sprint),
      error: () => this.sprint.set(null),
    });
  }

  private actionsFor(story: Story): StoryActions {
    return this.context.storyActions(story);
  }

  // The clicked button is disabled while loading or replaced afterwards, which drops focus to the
  // body and takes Escape handling away from the drawer.
  private run(
    request: Observable<Story>,
    successKey: string,
    focusIds: string[],
    params?: Record<string, string>,
  ): void {
    this.busy.set(true);
    // After a workflow move the next shortcut (legacy first menu entry) is the natural next step.
    const refocus = () => {
      const primary = this.menu().primary;
      restoreFocus(this.injector, this.host, [
        ...focusIds,
        ...(primary ? [ACTION_INFO[primary].testId] : []),
        'kn-story-detail-heading',
      ]);
    };
    request.subscribe({
      next: (story) => {
        this.busy.set(false);
        this.apply(story);
        this.changed.emit();
        this.success(successKey, params);
        refocus();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.sprintDraft.set(this.story()?.sprintId ?? null);
        this.fail(error);
        refocus();
      },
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

  private success(key: string, params?: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error)), { appearance: 'negative' })
      .subscribe();
  }

  private failMessage(key: string, params?: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'negative' })
      .subscribe();
  }
}
