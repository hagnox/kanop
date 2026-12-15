// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterRenderEffect,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiDay } from '@taiga-ui/cdk';
import {
  TUI_BREAKPOINT,
  TuiButton,
  TuiDataList,
  TuiDialog,
  TuiDialogService,
  TuiHint,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiBadge, TuiSegmented, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { Observable, catchError, concat, forkJoin, last, map, of, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { discardGuardOptions } from '../../../core/discard-guard';
import { DragSession } from '../../../core/drag/drag-session';
import { restoreFocus } from '../../../core/focus';
import { moveItem } from '../../../core/backlog/rank';
import { StoryApi } from '../../../core/backlog/story-api';
import { confirmAction } from '../../../core/confirm';
import { pluralKey } from '../../../core/i18n/plural';
import { DISPLAY_MODES, storedDisplayMode } from '../../../core/layout/display-mode';
import { storedFlag } from '../../../core/layout/stored-preference';
import { formatRange } from '../../../core/planning/format';
import {
  DEFAULT_VISIBLE_SPRINTS,
  SPRINT_COLUMN_GAP_REM,
  SprintRange,
  backlogNotesPerRow,
  clampSprintStart,
  joinRanges,
  noteWidthRem,
  notesWidthRem,
  renderedSprints,
  sprintColumnRem,
  sprintNotesPerRow,
  sprintStartAt,
  sprintStep,
  stretchedNoteRem,
  visibleSprintCount,
} from '../../../core/planning/sprint-paging';
import {
  DropAction,
  NO_SPRINT_ACTIONS,
  ReleaseActions,
  SprintActions,
  autoPlanMiss,
  dropAction,
  releaseActions,
  sprintActions,
} from '../../../core/planning/planning-rules';
import { ReleaseApi } from '../../../core/planning/release-api';
import { SprintApi } from '../../../core/planning/sprint-api';
import { ProjectContext } from '../../../core/project/project-context';
import { Feature, Story } from '../../../model/backlog';
import {
  Release,
  Sprint,
  planningStateAppearance,
  planningStateIcon,
} from '../../../model/planning';
import { PlanStoryList, StoryDrop, StoryPlanRequest } from '../plan-story-list/plan-story-list';
import { ReleaseDialog, ReleaseDialogData } from '../release-dialog/release-dialog';
import { PlanningTimeline } from '../planning-timeline/planning-timeline';
import {
  TIMEBOX_TABS,
  Timebox,
  TimeboxAction,
  TimeboxDetail,
  TimeboxTab,
} from '../timebox-detail/timebox-detail';
import { ReleaseList } from '../release-list/release-list';
import { ReleaseReport } from '../release-report/release-report';
import { SprintColumn } from '../sprint-column/sprint-column';
import { SprintDialog, SprintDialogData } from '../sprint-dialog/sprint-dialog';
import { SprintPlanData, SprintPlanDialog } from '../sprint-plan-dialog/sprint-plan-dialog';
import {
  SprintAutoplanData,
  SprintAutoplanDialog,
} from '../sprint-autoplan-dialog/sprint-autoplan-dialog';
import { SprintReport } from '../sprint-report/sprint-report';
import { sprintReportName } from '../../../core/reports/report-chart';
import {
  SprintGenerateData,
  SprintGenerateDialog,
} from '../sprint-generate-dialog/sprint-generate-dialog';
import { STORY_TABS, StoryDetail, StoryTab } from '../story-detail/story-detail';
import { openNotesDialog } from '../notes-dialog/notes-dialog';
import { NotesTarget } from '../../../model/notes';
import { openPokerVotes } from '../../../core/poker/open-votes';
import { STORY_PARAM, linkDetail } from '../../../core/details/detail-link';
import { DisplayModeSwitch } from '../../../shared/display-mode-switch/display-mode-switch';
import { DetailsDrawer } from '../../../shared/details-drawer/details-drawer';
import { RevealSelected } from '../../../shared/reveal-selected/reveal-selected';
import { neighbourOf } from '../../../core/details/neighbour';
import { confirmStoryDone } from '../../../core/backlog/story-done';
import { liveFeed } from '../../../core/events/live-feed';
import { applyChange, byOrderNumber, byRank } from '../../../core/events/live-order';
import { KanopEvent } from '../../../model/event';
import { RETROSPECTIVE_APP } from '../../../model/retrospective';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageMenu } from '../../../shared/page-header/page-menu';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';

type TimeboxRef = { kind: 'sprint' | 'release'; id: number };

/** The backlog column: estimated stories, which are outside every sprint (its read's filter). */
function inPlanningBacklog(story: Story): boolean {
  return story.sprintId === null && story.state === 'ESTIMATED';
}

/** Query params of a release or sprint opened in the details panel (legacy `/planning/:id/details`). */
const RELEASE_PARAM = 'release';
const SPRINT_PARAM = 'sprint';

@Component({
  imports: [
    PageHeader,
    PageMenu,
    PageToolbar,
    TuiDataList,
    CdkDropListGroup,
    CdkScrollable,
    DisplayModeSwitch,
    TimeboxDetail,
    PlanningTimeline,
    PlanStoryList,
    ReleaseList,
    ReleaseReport,
    SprintColumn,
    SprintReport,
    DetailsDrawer,
    RevealSelected,
    StoryDetail,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiHint,
    TuiLink,
    TuiDialog,
    TuiNotification,
    TuiSegmented,
    TuiSkeleton,
  ],
  selector: 'kn-project-planning',
  styleUrl: './project-planning.scss',
  templateUrl: './project-planning.html',
})
export class ProjectPlanning {
  private readonly releaseApi = inject(ReleaseApi);
  private readonly storyDetail = viewChild(StoryDetail);
  private readonly sprintApi = inject(SprintApi);
  private readonly storyApi = inject(StoryApi);
  private readonly featureApi = inject(FeatureApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  protected readonly dragging = inject(DragSession).active;
  private pendingFocus: string[] = [];
  protected readonly context = inject(ProjectContext);

  protected readonly releases = signal<Release[]>([]);
  protected readonly sprints = signal<Sprint[]>([]);
  /** Every sprint of the project, for the release timeline. */
  protected readonly projectSprints = signal<Sprint[]>([]);
  protected readonly sprintStories = signal<Record<number, Story[]>>({});
  protected readonly backlog = signal<Story[]>([]);
  protected readonly features = signal<Feature[]>([]);
  protected readonly inProgressSprintId = signal<number | null>(null);
  protected readonly selectedReleaseId = signal<number | null>(null);
  protected readonly selectedStoryId = signal<number | null>(null);
  /** Release or sprint shown in the details panel instead of a story (`?release=` / `?sprint=`). */
  private readonly timeboxReleaseId = signal<number | null>(null);
  private readonly timeboxSprintId = signal<number | null>(null);
  protected readonly selectedTimebox = computed<TimeboxRef | null>(() => {
    const sprintId = this.timeboxSprintId();
    if (sprintId !== null) {
      return { kind: 'sprint', id: sprintId };
    }
    const releaseId = this.timeboxReleaseId();
    return releaseId === null ? null : { kind: 'release', id: releaseId };
  });
  protected readonly timeboxTab = signal<TimeboxTab>('details');
  protected readonly detailTab = signal<StoryTab>('details');
  protected readonly detailFocus = signal(false);
  protected readonly visionExpanded = signal(false);
  /** The collapsed vision is longer than its three lines, so the toggle is offered. */
  protected readonly visionCut = signal(false);
  private readonly visionRef = viewChild<ElementRef<HTMLElement>>('vision');
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly sprintsLoading = signal(false);
  protected readonly announcement = signal('');
  protected readonly placeholders = [1, 2, 3];
  protected readonly modes = DISPLAY_MODES;
  protected readonly mode = storedDisplayMode('planning', DISPLAY_MODES, 'small');
  /** Legacy has no backlog column: hiding it gives the sprints the room for three columns. */
  protected readonly backlogShown = storedFlag('kn-planning-backlog', true);
  /**
   * A phone has room for one column: the sprints, or the backlog in their place (the story menu
   * still plans into a sprint). The sprints come first; the choice is not stored.
   */
  protected readonly phone = computed(() => this.breakpoint() === 'mobile');
  private readonly phoneBacklog = signal(false);
  protected readonly backlogVisible = computed(() =>
    this.phone() ? this.phoneBacklog() : this.backlogShown(),
  );
  private readonly sprintArea = viewChild<ElementRef<HTMLElement>>('sprintArea');
  private readonly pageStart = signal(0);

  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  protected readonly pokerVotes = openPokerVotes(this.projectId);
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.applyEvent(event),
    reset: () => this.refresh(),
  });
  /** The project's releases, sprints, backlog and features; then the shown release's sprints. */
  private readonly readPlan = this.live.latest();
  private readonly readSprints = this.live.latest();
  protected readonly failureMessage = computed(() =>
    errorMessage(this.transloco, this.failureCode()),
  );
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly adminOnArchived = computed(() => this.archived() && this.context.canWrite());
  protected readonly canPlan = this.context.canPlanStories;

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly releaseReportOpen = signal(false);
  protected readonly reportSprint = signal<Sprint | null>(null);
  protected readonly releaseReportOptions = computed(() => {
    this.translation();
    return { label: this.transloco.translate('reports.open'), size: 'l' as const };
  });
  protected readonly sprintReportOptions = computed(() => {
    this.translation();
    return { label: this.transloco.translate('reports.open'), size: 'l' as const };
  });
  protected readonly reportName = computed(() => {
    this.translation();
    const sprint = this.reportSprint();
    return sprint
      ? sprintReportName(
          this.transloco.translate('planning.sprints.title', { index: sprint.index }),
          sprint.goal,
        )
      : '';
  });

  private readonly remPx = computed(() => {
    this.columnsWidth();
    const root = this.host.nativeElement.ownerDocument.documentElement;
    return parseFloat(getComputedStyle(root).fontSize) || 16;
  });
  /** Width of the backlog and sprint columns together in px, 0 until measured. */
  private readonly columnsWidth = signal(0);
  private readonly columnsRef = viewChild<ElementRef<HTMLElement>>('columns');
  /** The backlog holds whole notes of the chosen size, as many as the sprint columns leave. */
  private readonly backlogNotes = computed(() => {
    const width = this.columnsWidth();
    return width === 0 ? 2 : backlogNotesPerRow(width, this.mode(), this.remPx());
  });
  /**
   * Width in px the sprint columns can take, 0 until measured (then every sprint is shown). Worked
   * out from the one measure of the columns area, with notes of the chosen size: the sprint strip
   * itself is narrowed to its columns.
   */
  private readonly areaWidth = computed(() => {
    const columns = this.columnsWidth();
    if (columns === 0 || !this.backlogVisible() || this.phone()) {
      return columns;
    }
    const backlog = notesWidthRem(this.mode(), this.backlogNotes());
    return Math.max(columns - (backlog + SPRINT_COLUMN_GAP_REM) * this.remPx(), 0);
  });
  /** Sprint columns that fit the area, 1 to 6 (legacy stops at 3). */
  protected readonly visibleCount = computed(() => {
    const width = this.areaWidth();
    return width === 0
      ? DEFAULT_VISIBLE_SPRINTS
      : visibleSprintCount(width, this.remPx(), sprintColumnRem(this.mode()));
  });
  /**
   * Sprint columns sized by whole notes, null in list mode (rows take any width), on a phone and
   * until measured: the columns then share the area equally.
   */
  private readonly notesPerSprint = computed(() => {
    const width = this.areaWidth();
    const mode = this.mode();
    return width === 0 || mode === 'list' || this.phone()
      ? null
      : sprintNotesPerRow(width, this.visibleCount(), mode, this.remPx());
  });
  /**
   * Note width in rem: the whole-note columns stretched to fill the row (at most a quarter more), or
   * the chosen width where the columns are not sized by their notes.
   */
  protected readonly noteWidth = computed(() => {
    const notesPerSprint = this.notesPerSprint();
    const mode = this.mode();
    if (notesPerSprint === null) {
      return noteWidthRem(mode);
    }
    return stretchedNoteRem(
      this.columnsWidth(),
      mode,
      {
        backlogNotes: this.backlogVisible() ? this.backlogNotes() : 0,
        sprints: this.visibleCount(),
        notesPerSprint,
      },
      this.remPx(),
    );
  });
  protected readonly backlogWidth = computed(() =>
    notesWidthRem(this.mode(), this.backlogNotes(), this.noteWidth()),
  );
  /** Width of a sprint column in rem: whole stretched notes, null when not sized by its notes. */
  protected readonly sprintColumnWidth = computed(() => {
    const notesPerSprint = this.notesPerSprint();
    return notesPerSprint === null
      ? null
      : sprintColumnRem(this.mode(), notesPerSprint, this.noteWidth());
  });
  /**
   * The sprint strip is as wide as its visible columns: the room the stretched notes cannot take
   * stays empty after it instead of showing a cut next or previous sprint.
   */
  protected readonly stripWidth = computed(() => {
    const column = this.sprintColumnWidth();
    const count = this.visibleCount();
    return column === null ? null : count * column + (count - 1) * SPRINT_COLUMN_GAP_REM;
  });
  /** Columns are equal and evenly spaced, so their offsets need no layout read. */
  private readonly step = computed(() => {
    const column = this.sprintColumnWidth();
    return column === null
      ? sprintStep(this.areaWidth(), this.visibleCount(), this.remPx())
      : (column + SPRINT_COLUMN_GAP_REM) * this.remPx();
  });
  private scrollFrame = 0;
  protected readonly start = computed(() =>
    clampSprintStart(this.pageStart(), this.visibleCount(), this.sprints().length),
  );
  protected readonly visibleSprints = computed(() =>
    this.sprints().slice(this.start(), this.start() + this.visibleCount()),
  );
  /**
   * Every sprint column is rendered so a drag can reach any of them: the CDK only connects the
   * lists present when the drag starts, and a page change during the drag would remove the source
   * list. The columns outside the page are inert (out of the tab order and of the accessibility
   * tree) except during a drag, when the CDK auto-scroll can bring them in.
   */
  protected outOfPage(index: number): boolean {
    const start = this.start();
    return !this.dragging() && (index < start || index >= start + this.visibleCount());
  }
  /**
   * Columns drawn with their stories; the others draw stand-ins of the same size, so a large
   * release stays cheap and a drop list keeps its size when its stories appear. A drag only widens
   * the range: the columns it scrolled through, its own list included, keep their stories.
   */
  private readonly cardRange = linkedSignal<{ page: SprintRange; dragging: boolean }, SprintRange>({
    source: () => ({
      page: renderedSprints(this.start(), this.visibleCount(), this.sprints().length),
      dragging: this.dragging(),
    }),
    computation: ({ page, dragging }, previous) =>
      dragging && previous ? joinRanges(previous.value, page) : page,
  });
  protected deferred(index: number): boolean {
    const { from, to } = this.cardRange();
    return index < from || index >= to;
  }
  protected readonly pageable = computed(() => this.sprints().length > this.visibleCount());
  protected readonly canPagePrevious = computed(() => this.start() > 0);
  protected readonly canPageNext = computed(
    () => this.start() + this.visibleCount() < this.sprints().length,
  );

  protected readonly selectedRelease = computed(
    () => this.releases().find((release) => release.id === this.selectedReleaseId()) ?? null,
  );
  protected readonly releaseContext = computed(() => ({
    releases: this.releases(),
    sprints: this.sprints(),
    inProgressSprintId: this.inProgressSprintId(),
  }));
  protected readonly releaseActionMap = computed(() => {
    const map = new Map<number, ReleaseActions>();
    for (const release of this.releases()) {
      map.set(release.id, releaseActions(release, this.canPlan(), this.releaseContext()));
    }
    return map;
  });
  protected readonly selectedActions = computed(() => {
    const release = this.selectedRelease();
    return release ? (this.releaseActionMap().get(release.id) ?? null) : null;
  });
  protected readonly sprintActionMap = computed(() => {
    const release = this.selectedRelease();
    const map = new Map<number, SprintActions>();
    if (release) {
      for (const sprint of this.sprints()) {
        map.set(sprint.id, sprintActions(sprint, release, this.canPlan(), this.releaseContext()));
      }
    }
    return map;
  });
  protected readonly timebox = computed<Timebox | null>(() => {
    const selected = this.selectedTimebox();
    if (selected?.kind === 'sprint') {
      const sprint = this.sprints().find((item) => item.id === selected.id);
      return sprint ? { kind: 'sprint', sprint } : null;
    }
    if (selected?.kind === 'release') {
      const release = this.releases().find((item) => item.id === selected.id);
      return release ? { kind: 'release', release } : null;
    }
    return null;
  });
  protected readonly timeboxActions = computed(() => {
    const timebox = this.timebox();
    if (!timebox) {
      return null;
    }
    return timebox.kind === 'sprint'
      ? (this.sprintActionMap().get(timebox.sprint.id) ?? null)
      : (this.releaseActionMap().get(timebox.release.id) ?? null);
  });
  protected readonly detailOpen = computed(
    () => this.selectedStoryId() !== null || this.timebox() !== null,
  );
  protected readonly allStories = computed(() => [
    ...this.backlog(),
    ...Object.values(this.sprintStories()).flat(),
  ]);

  protected readonly appearance = planningStateAppearance;
  protected readonly icon = planningStateIcon;

  constructor() {
    linkDetail(STORY_PARAM, {
      notFound: 'STORY_NOT_FOUND',
      tabs: STORY_TABS,
      tab: this.detailTab,
    }).bind(this.selectedStoryId);
    for (const [param, selected, notFound] of [
      [RELEASE_PARAM, this.timeboxReleaseId, 'RELEASE_NOT_FOUND'],
      [SPRINT_PARAM, this.timeboxSprintId, 'SPRINT_NOT_FOUND'],
    ] as const) {
      linkDetail(param, { notFound, tabs: TIMEBOX_TABS, tab: this.timeboxTab }).bind(selected);
    }
    effect(() => {
      this.selectedReleaseId();
      untracked(() => this.visionExpanded.set(false));
    });
    // The opening drawer leaves room for fewer sprint columns: the page follows the open story's
    // sprint, which a scroll into view cannot reach (columns off the page are paged, not scrolled).
    // A story opened from a link is selected before the plan is read: it runs again once loaded.
    // Not on every list change, so live updates and the user's own paging are left alone.
    effect(() => {
      const storyId = this.selectedStoryId();
      const count = this.visibleCount();
      if (storyId !== null && !this.loading()) {
        untracked(() => this.showSprintOf(storyId, count));
      }
    });
    afterRenderEffect((onCleanup) => {
      const columns = this.columnsRef()?.nativeElement;
      if (!columns || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.columnsWidth.set(columns.clientWidth));
      observer.observe(columns);
      onCleanup(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      const area = this.sprintArea()?.nativeElement;
      const left = this.start() * this.step();
      this.sprints();
      if (area && !this.dragging()) {
        area.scrollLeft = left;
      }
    });
    afterRenderEffect(() => {
      this.start();
      this.visibleCount();
      if (!this.dragging()) {
        this.keepFocusInPage();
      }
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.scrollFrame));
    afterRenderEffect(() => {
      const element = this.visionRef()?.nativeElement;
      if (element && !this.visionExpanded()) {
        this.visionCut.set(element.scrollHeight > element.clientHeight);
      }
    });
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => this.load(id, true));
      }
    });
  }

  protected sprintActionsOf(sprint: Sprint): SprintActions {
    return this.sprintActionMap().get(sprint.id) ?? NO_SPRINT_ACTIONS;
  }

  protected storiesOf(sprint: Sprint): Story[] {
    return this.sprintStories()[sprint.id] ?? [];
  }

  protected range(release: Release): string {
    return formatRange(release.startDate, release.endDate, this.transloco.getActiveLang());
  }

  protected retry(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, true);
    }
  }

  protected toggleBacklog(): void {
    this.backlogShown.set(!this.backlogShown());
  }

  /** A phone shows one column: the sprints or the backlog, picked by a labelled switch. */
  protected showBacklogOnPhone(backlog: boolean): void {
    this.phoneBacklog.set(backlog);
  }

  protected page(step: -1 | 1): void {
    this.pageStart.set(this.start() + step);
  }

  /**
   * The drag auto-scroll moved the strip: the pager follows (once per frame), the strip snaps to
   * that column after the drop.
   */
  protected onSprintScroll(): void {
    if (!this.dragging() || this.scrollFrame) {
      return;
    }
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = 0;
      const area = this.sprintArea()?.nativeElement;
      if (area && this.dragging()) {
        this.pageStart.set(sprintStartAt(area.scrollLeft, this.step()));
      }
    });
  }

  /**
   * A resize or a page change made the focused column inert (the browser would drop the focus on
   * the body): the focus goes to the first visible column.
   */
  private keepFocusInPage(): void {
    const area = this.sprintArea()?.nativeElement;
    const focused = area?.ownerDocument.activeElement;
    const first = this.visibleSprints()[0];
    if (!area || !first || !focused || !area.contains(focused) || !focused.closest('[inert]')) {
      return;
    }
    area
      .querySelector<HTMLElement>(`[data-testid="kn-sprint-${first.id}-title"]`)
      ?.focus({ preventScroll: true });
  }

  /** Legacy "Plan stories": the checked estimated stories join the sprint, one after the other. */
  protected openPlanDialog(sprint: Sprint): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const label = this.transloco.translate('planning.sprints.title', { index: sprint.index });
    this.dialogs
      .open<Story[]>(new PolymorpheusComponent(SprintPlanDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('planning.plan.title', { sprint: label }),
        size: 'm',
        data: { sprint, stories: this.backlog(), pkey: this.pkey() } satisfies SprintPlanData,
      })
      .subscribe((stories) =>
        this.run(
          concat(...stories.map((story) => this.storyApi.plan(id, story.id, sprint.id))).pipe(
            last(),
          ),
          'planning.plan.done',
          undefined,
          { count: String(stories.length), sprint: label },
        ),
      );
  }

  /** Legacy "Auto planning", pre-filled with the velocity of the last done sprint. */
  protected openAutoplanDialog(sprint: Sprint): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const label = this.transloco.translate('planning.sprints.title', { index: sprint.index });
    this.autoPlan(label, 'planning.autoPlan', 1, {
      plan: (velocity) => this.sprintApi.autoPlan(id, sprint.id, velocity),
    });
  }

  /** Legacy release "Auto planning": the waiting sprints of the release, filled in order. */
  protected openReleaseAutoplanDialog(release: Release): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const waiting = this.sprints().filter((sprint) => sprint.state === 'WAIT').length;
    this.autoPlan(release.name, 'planning.releaseAutoPlan', waiting, {
      plan: (velocity) => this.releaseApi.autoPlan(id, release.id, velocity),
      hint: 'planning.releaseAutoPlan.hint',
      failed: 'planning.releaseAutoPlan.failed',
    });
  }

  /**
   * Opens the auto planning dialog, then reports what got planned in `target` (a sprint or a
   * release, with `waiting` sprints waiting to start) and how many estimated stories the backlog
   * still holds, or why nothing was planned.
   */
  private autoPlan(
    target: string,
    keys: 'planning.autoPlan' | 'planning.releaseAutoPlan',
    waiting: number,
    data: Omit<SprintAutoplanData, 'velocity' | 'velocitySprint'>,
  ): void {
    const lastDone = [...this.sprints()]
      .filter((s) => s.state === 'DONE' && s.velocity !== null)
      .sort((a, b) => b.orderNumber - a.orderNumber)[0];
    const estimated = this.backlog().length;
    this.dialogs
      .open<Story[]>(new PolymorpheusComponent(SprintAutoplanDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate(`${keys}.title`, { target }),
        size: 's',
        data: {
          ...data,
          velocity: lastDone?.velocity ?? null,
          velocitySprint: lastDone
            ? this.transloco.translate('planning.sprints.title', { index: lastDone.index })
            : null,
        } satisfies SprintAutoplanData,
      })
      .subscribe((planned) => {
        this.refresh();
        const left = Math.max(estimated - planned.length, 0);
        const leftKey =
          left === 0
            ? 'planning.autoPlan.leftNone'
            : pluralKey(this.transloco, 'planning.autoPlan.left', left);
        const miss = planned.length === 0 ? autoPlanMiss(estimated, waiting) : null;
        const key =
          miss !== null
            ? `${keys}.${miss}`
            : pluralKey(this.transloco, `${keys}.done`, planned.length);
        const message = [
          this.transloco.translate(key, { count: planned.length, target }),
          ...(miss === 'noEstimated' ? [] : [this.transloco.translate(leftKey, { count: left })]),
        ].join(' ');
        this.announcement.set(message);
        this.notifications
          .open(message, { appearance: planned.length === 0 ? 'info' : 'positive' })
          .subscribe();
      });
  }

  protected selectRelease(release: Release): void {
    const id = this.projectId();
    if (id === null || release.id === this.selectedReleaseId()) {
      return;
    }
    this.selectedReleaseId.set(release.id);
    this.loadSprints(id, release.id, true).subscribe(() => this.revealCurrentSprint());
  }

  protected openStory(story: Story): void {
    if (this.pokerVotes.has(story.id)) {
      this.detailTab.set('poker');
    }
    this.setTimebox(null);
    this.selectedStoryId.set(story.id);
  }

  /** Opens a sprint or release in the details panel, once unsaved story edits may be lost. */
  protected openTimebox(kind: 'sprint' | 'release', id: number): void {
    const detail = this.storyDetail();
    const apply = () => {
      this.selectedStoryId.set(null);
      this.setTimebox({ kind, id });
    };
    if (detail) {
      detail.confirmDiscard().subscribe(apply);
    } else {
      apply();
    }
  }

  /** Another release or sprint opens on its Details tab (the link drops the tab param). */
  private setTimebox(timebox: TimeboxRef | null): void {
    const current = this.selectedTimebox();
    if (timebox && (timebox.kind !== current?.kind || timebox.id !== current.id)) {
      this.timeboxTab.set('details');
    }
    this.timeboxReleaseId.set(timebox?.kind === 'release' ? timebox.id : null);
    this.timeboxSprintId.set(timebox?.kind === 'sprint' ? timebox.id : null);
  }

  protected closeTimebox(): void {
    this.setTimebox(null);
    this.detailFocus.set(false);
  }

  private timeboxNeighbours(): { kind: 'sprint' | 'release'; ids: number[] } | null {
    const selected = this.selectedTimebox();
    if (!selected) {
      return null;
    }
    const items = selected.kind === 'sprint' ? this.sprints() : this.releases();
    return {
      kind: selected.kind,
      ids: [...items].sort((a, b) => a.orderNumber - b.orderNumber).map((item) => item.id),
    };
  }

  protected timeboxNeighbour(step: -1 | 1): number | null {
    const list = this.timeboxNeighbours();
    const selected = this.selectedTimebox();
    if (!list || !selected) {
      return null;
    }
    return list.ids[list.ids.indexOf(selected.id) + step] ?? null;
  }

  protected openTimeboxNeighbour(step: -1 | 1): void {
    const id = this.timeboxNeighbour(step);
    const selected = this.selectedTimebox();
    if (id !== null && selected) {
      this.setTimebox({ kind: selected.kind, id });
    }
  }

  /** Members open the sprint's retrospective board while the retrospective app is active. */
  protected retrospectiveLink(timebox: Timebox): (string | number)[] | null {
    return timebox.kind === 'sprint' &&
      this.context.member() &&
      this.context.isAppActive(RETROSPECTIVE_APP)
      ? ['..', 'retrospective', timebox.sprint.id]
      : null;
  }

  protected runTimeboxAction(action: TimeboxAction): void {
    const timebox = this.timebox();
    if (!timebox) {
      return;
    }
    if (timebox.kind === 'sprint') {
      const { sprint } = timebox;
      if (action === 'edit') {
        this.openSprintDialog(sprint);
      } else if (action === 'report') {
        this.openSprintReport(sprint);
      } else {
        this.sprintTransition(sprint, action);
      }
      return;
    }
    const { release } = timebox;
    if (action === 'edit') {
      this.openReleaseDialog(release);
    } else if (action === 'report') {
      this.openReleaseReport();
    } else {
      this.releaseTransition(release, action);
    }
  }

  protected neighbour(step: -1 | 1): Story | null {
    const columns = [this.backlog(), ...Object.values(this.sprintStories())];
    return neighbourOf(columns, this.selectedStoryId(), step);
  }

  /** Switches to the previous or next story once unsaved edits of the open one may be lost. */
  protected openNeighbour(step: -1 | 1): void {
    const story = this.neighbour(step);
    const detail = this.storyDetail();
    if (!story || !detail) {
      return;
    }
    detail.confirmDiscard().subscribe(() => this.openStory(story));
  }

  protected closeStory(): void {
    this.selectedStoryId.set(null);
    this.detailFocus.set(false);
  }

  protected onStoryDeleted(): void {
    this.closeStory();
    this.refresh();
  }

  protected refresh(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, false);
    }
  }

  /** The Notes tab of a release edits its vision; the other fields are sent back unchanged. */
  protected saveReleaseVision(vision: string): void {
    const id = this.projectId();
    const release = this.timebox();
    if (id === null || release?.kind !== 'release') {
      return;
    }
    const { id: releaseId, name, startDate, endDate } = release.release;
    this.run(
      this.releaseApi.update(id, releaseId, { name, vision, startDate, endDate }),
      'planning.releases.saved',
    );
  }

  protected openReleaseReport(): void {
    this.releaseReportOpen.set(true);
  }

  protected openSprintReport(sprint: Sprint): void {
    this.reportSprint.set(sprint);
  }

  protected openReleaseNotes(release: Release): void {
    this.openNotes({ kind: 'release', id: release.id }, release.name);
  }

  protected openSprintNotes(sprint: Sprint): void {
    this.openNotes(
      { kind: 'sprint', id: sprint.id },
      this.transloco.translate('planning.sprints.title', { index: sprint.index }),
    );
  }

  private openNotes(target: NotesTarget, name: string): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    openNotesDialog(this.dialogs, {
      projectId: id,
      target,
      name,
      settingsLink: this.context.canManageNotesTemplates()
        ? ['/projects', this.pkey(), 'settings', 'notes-templates']
        : null,
    });
  }

  protected openReleaseDialog(release: Release | null): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const last = [...this.releases()].sort((a, b) => b.orderNumber - a.orderNumber)[0];
    const suggestedStart = last
      ? this.nextDay(last.endDate)
      : (this.context.project()?.startDate ?? TuiDay.currentLocal().toJSON());
    this.dialogs
      .open<Release>(new PolymorpheusComponent(ReleaseDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate(
          release ? 'planning.releases.editTitle' : 'planning.releases.createTitle',
        ),
        size: 'm',
        data: { projectId: id, release, suggestedStart } satisfies ReleaseDialogData,
      })
      .subscribe((saved) => {
        this.selectedReleaseId.set(saved.id);
        this.refresh();
        this.notify('planning.releases.saved');
      });
  }

  protected openSprintDialog(sprint: Sprint | null): void {
    const id = this.projectId();
    const release = this.selectedRelease();
    if (id === null || release === null) {
      return;
    }
    const last = [...this.sprints()].sort((a, b) => b.orderNumber - a.orderNumber)[0];
    const suggestedStart = last ? this.nextDay(last.endDate) : release.startDate;
    this.dialogs
      .open<Sprint>(new PolymorpheusComponent(SprintDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate(
          sprint ? 'planning.sprints.editTitle' : 'planning.sprints.createTitle',
        ),
        size: 'm',
        data: { projectId: id, release, sprint, suggestedStart } satisfies SprintDialogData,
      })
      .subscribe(() => {
        this.refresh();
        this.notify('planning.sprints.saved');
      });
  }

  protected openGenerateDialog(): void {
    const id = this.projectId();
    const release = this.selectedRelease();
    if (id === null || release === null) {
      return;
    }
    this.dialogs
      .open<Sprint[]>(new PolymorpheusComponent(SprintGenerateDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('planning.sprints.generate'),
        size: 's',
        data: { projectId: id, releaseId: release.id } satisfies SprintGenerateData,
      })
      .subscribe((created) => {
        this.refresh();
        this.notify(pluralKey(this.transloco, 'planning.sprints.generated', created.length), {
          count: String(created.length),
        });
      });
  }

  protected releaseTransition(
    release: Release,
    action: 'activate' | 'close' | 'reopen' | 'delete' | 'unplanAll',
  ): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const params = {
      name: release.name,
      stories: this.storyCount(this.unfinishedStories(release)),
    };
    confirmAction(
      this.dialogs,
      this.transloco,
      `planning.confirm.release.${action}.title`,
      `planning.confirm.release.${action}.content`,
      params,
      `planning.confirm.release.${action}.yes`,
      action === 'delete' || action === 'unplanAll' ? 'primary-destructive' : 'primary',
    ).subscribe(() => {
      if (action === 'unplanAll') {
        this.run(
          this.releaseApi.unplanAll(id, release.id),
          'planning.releases.done.unplanAll',
          undefined,
          (moved) => ({ ...params, stories: this.storyCount(moved.length) }),
        );
        return;
      }
      const call: Observable<unknown> =
        action === 'delete'
          ? this.releaseApi.delete(id, release.id)
          : this.releaseApi[action](id, release.id);
      this.run(
        call,
        `planning.releases.done.${action}`,
        () => {
          if (action === 'delete' && this.selectedReleaseId() === release.id) {
            this.selectedReleaseId.set(null);
          }
        },
        params,
      );
    });
  }

  /** The unfinished stories of the loaded waiting sprints of the release. */
  private unfinishedStories(release: Release): number {
    return this.sprints()
      .filter((s) => s.releaseId === release.id && s.state === 'WAIT')
      .reduce((sum, s) => sum + s.storyCount - s.doneStoryCount, 0);
  }

  /** "3 stories". */
  private storyCount(count: number): string {
    return this.transloco.translate(pluralKey(this.transloco, 'details.counts.stories', count), {
      count,
    });
  }

  protected sprintTransition(
    sprint: Sprint,
    action: 'activate' | 'close' | 'reopen' | 'delete' | 'unplanAll',
  ): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const ordered = [...this.sprints()].sort((a, b) => a.orderNumber - b.orderNumber);
    const next = ordered[ordered.findIndex((s) => s.id === sprint.id) + 1];
    const contentKey =
      action === 'close'
        ? `planning.confirm.sprint.close.${next ? 'next' : 'backlog'}`
        : `planning.confirm.sprint.${action}.content`;
    confirmAction(
      this.dialogs,
      this.transloco,
      `planning.confirm.sprint.${action}.title`,
      contentKey,
      { index: String(sprint.index), next: String(next?.index ?? '') },
      `planning.confirm.sprint.${action}.yes`,
      action === 'delete' || action === 'unplanAll' ? 'primary-destructive' : 'primary',
    ).subscribe(() => {
      const call: Observable<unknown> =
        action === 'delete'
          ? this.sprintApi.delete(id, sprint.id)
          : this.sprintApi[action](id, sprint.id);
      this.run(call, `planning.sprints.done.${action}`);
    });
  }

  protected onDropped(drop: StoryDrop): void {
    const action = dropAction(drop.story, drop.from, drop.to, drop.index, this.canPlan());
    if (action) {
      if (drop.keyboard) {
        this.keepFocus(drop.story);
      }
      this.apply(drop, action);
    }
  }

  protected onPlan(request: StoryPlanRequest): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    this.keepFocus(request.story);
    this.run(
      this.storyApi.plan(id, request.story.id, request.sprint.id),
      'planning.story.planned',
      undefined,
      {
        id: `${this.pkey()}-${request.story.uid}`,
        sprint: this.transloco.translate('planning.sprints.title', { index: request.sprint.index }),
      },
    );
  }

  protected onUnplan(story: Story): void {
    const id = this.projectId();
    if (id !== null) {
      this.keepFocus(story);
      this.run(this.storyApi.unplan(id, story.id), 'planning.story.unplanned', undefined, {
        id: `${this.pkey()}-${story.uid}`,
      });
    }
  }

  protected onDone(story: Story): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const label = `${this.pkey()}-${story.uid}`;
    confirmStoryDone(this.dialogs, this.transloco, story, label).subscribe(() =>
      this.run(this.storyApi.done(id, story.id), 'planning.story.markedDone', undefined, {
        id: label,
      }),
    );
  }

  protected onUndone(story: Story): void {
    const id = this.projectId();
    if (id !== null) {
      this.run(this.storyApi.undone(id, story.id), 'planning.story.markedUndone', undefined, {
        id: `${this.pkey()}-${story.uid}`,
      });
    }
  }

  protected onShift(story: Story): void {
    const id = this.projectId();
    if (id !== null) {
      this.keepFocus(story);
      this.run(this.storyApi.shiftToNext(id, story.id), 'backlog.detail.shifted', undefined, {
        id: `${this.pkey()}-${story.uid}`,
      });
    }
  }

  private keepFocus(story: Story): void {
    this.pendingFocus = [`kn-plan-story-${story.uid}-menu`, `kn-plan-story-${story.uid}-open`];
  }

  private flushFocus(): void {
    if (this.pendingFocus.length > 0) {
      restoreFocus(this.injector, this.host.nativeElement, this.pendingFocus);
      this.pendingFocus = [];
    }
  }

  private apply(drop: StoryDrop, action: DropAction): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    const label = `${this.pkey()}-${drop.story.uid}`;
    if (action.type === 'unplan') {
      this.run(this.storyApi.unplan(id, drop.story.id), 'planning.story.unplanned', undefined, {
        id: label,
      });
      return;
    }
    const sprint = drop.to.kind === 'sprint' ? drop.to.sprint : null;
    const sprintLabel = sprint
      ? this.transloco.translate('planning.sprints.title', { index: sprint.index })
      : '';
    if (action.type === 'plan') {
      this.run(
        this.storyApi.plan(id, drop.story.id, action.sprintId, action.rank),
        'planning.story.planned',
        undefined,
        { id: label, sprint: sprintLabel },
      );
      return;
    }
    const list = this.sprintStories()[action.sprintId] ?? [];
    const from = list.findIndex((story) => story.id === drop.story.id);
    if (from < 0) {
      return;
    }
    this.sprintStories.update((all) => ({
      ...all,
      [action.sprintId]: moveItem(list, from, drop.index),
    }));
    this.run(
      this.storyApi.rank(id, drop.story.id, action.rank),
      'planning.story.reordered',
      undefined,
      { id: label, position: String(action.rank) },
    );
  }

  private run<T>(
    call: Observable<T>,
    messageKey: string,
    onSuccess?: () => void,
    params?: Record<string, string> | ((result: T) => Record<string, string>),
  ): void {
    call.subscribe({
      next: (result) => {
        onSuccess?.();
        const values = typeof params === 'function' ? params(result) : params;
        this.announcement.set(this.transloco.translate(messageKey, values));
        this.notify(messageKey, values);
        this.refresh();
      },
      error: (error: unknown) => {
        this.fail(error);
        this.refresh();
      },
    });
  }

  private load(projectId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
    }
    this.failed.set(false);
    this.failureCode.set('UNKNOWN');
    const read = forkJoin({
      releases: this.releaseApi.list(projectId),
      allSprints: this.sprintApi.list(projectId),
      backlog: this.storyApi.list(projectId, { bucket: 'BACKLOG', state: 'ESTIMATED' }),
      features: this.featureApi.list(projectId),
    });
    this.readPlan(read).subscribe({
      next: ({ releases, allSprints, backlog, features }) => {
        this.releases.set(releases);
        this.projectSprints.set(allSprints);
        this.inProgressSprintId.set(
          allSprints.find((sprint) => sprint.state === 'IN_PROGRESS')?.id ?? null,
        );
        this.backlog.set(backlog);
        this.features.set(features);
        const current = releases.find((release) => release.id === this.selectedReleaseId());
        const selected = current ?? this.defaultRelease(releases);
        this.selectedReleaseId.set(selected?.id ?? null);
        if (selected) {
          this.loadSprints(projectId, selected.id, initial).subscribe(() => {
            if (initial) {
              this.revealCurrentSprint();
            }
            this.flushFocus();
          });
        } else {
          this.sprints.set([]);
          this.sprintStories.set({});
          this.loading.set(false);
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failed.set(true);
        this.failureCode.set(apiError(error).code);
      },
    });
  }

  private loadSprints(
    projectId: number,
    releaseId: number,
    showSkeleton: boolean,
  ): Observable<void> {
    if (showSkeleton) {
      this.sprintsLoading.set(true);
    }
    const read = this.sprintApi
      .listByRelease(projectId, releaseId)
      .pipe(
        switchMap((sprints) =>
          (sprints.length
            ? forkJoin(
                sprints.map((sprint) => this.storyApi.list(projectId, { sprintId: sprint.id })),
              )
            : of([] as Story[][])
          ).pipe(map((stories) => ({ sprints, stories }))),
        ),
      );
    // The lists are set after the read, so a read cancelled by a newer one sets nothing.
    return this.readSprints(read).pipe(
      map(({ sprints, stories }) => {
        if (this.selectedReleaseId() === releaseId) {
          this.sprints.set(sprints);
          this.sprintStories.set(
            Object.fromEntries(sprints.map((sprint, i) => [sprint.id, stories[i]])),
          );
        }
        this.sprintsLoading.set(false);
        this.loading.set(false);
      }),
      catchError((error: unknown) => {
        this.loadFailed(error);
        return of(undefined);
      }),
    );
  }

  /**
   * A change made elsewhere (push.md R.4): the backlog column and the sprints of the shown release
   * follow it. Columns drawn as stand-ins (U.10) only count their stories, so they follow too.
   */
  private applyEvent(event: KanopEvent): void {
    switch (event.entity) {
      case 'story':
        this.applyStory(event);
        break;
      case 'sprint':
        this.applySprint(event);
        break;
      case 'release':
        this.releases.update((releases) => applyChange(releases, event, { order: byOrderNumber }));
        // The shown release is gone, or the first one came: the page picks its release again.
        if (
          this.selectedReleaseId() === null
            ? event.change === 'created'
            : event.id === this.selectedReleaseId() && event.item === null
        ) {
          this.refresh();
        }
        if (event.item === null && event.id === this.timeboxReleaseId()) {
          this.closeTimebox();
        }
        break;
      case 'feature':
        this.features.update((features) => applyChange(features, event));
        break;
    }
  }

  /** A story is planned, unplanned, ranked or moved between sprints: each list takes its part. */
  private applyStory(event: KanopEvent): void {
    this.backlog.update((stories) =>
      applyChange(stories, event, { belongs: inPlanningBacklog, order: byRank }),
    );
    this.sprintStories.update((lists) => {
      let changed = false;
      const next: Record<number, Story[]> = {};
      for (const [key, stories] of Object.entries(lists)) {
        const sprintId = Number(key);
        next[sprintId] = applyChange(stories, event, {
          belongs: (story) => story.sprintId === sprintId,
          order: byRank,
        });
        changed ||= next[sprintId] !== stories;
      }
      return changed ? next : lists;
    });
  }

  private applySprint(event: KanopEvent): void {
    // The order of `GET /sprints`: by release, then by sprint.
    const releaseOrder = new Map(
      this.releases().map((release) => [release.id, release.orderNumber]),
    );
    const release = (sprint: Sprint) =>
      releaseOrder.get(sprint.releaseId) ?? Number.MAX_SAFE_INTEGER;
    this.projectSprints.update((sprints) =>
      applyChange(sprints, event, {
        order: (a, b) => release(a) - release(b) || byOrderNumber(a, b),
      }),
    );
    this.inProgressSprintId.set(
      this.projectSprints().find((sprint) => sprint.state === 'IN_PROGRESS')?.id ?? null,
    );
    const releaseId = this.selectedReleaseId();
    const before = this.sprints();
    const after = applyChange(before, event, {
      belongs: (sprint) => sprint.releaseId === releaseId,
      order: byOrderNumber,
    });
    if (after === before) {
      return;
    }
    this.sprints.set(after);
    // A new sprint starts empty; the stories of a deleted one come back by their own events.
    this.sprintStories.update((lists) =>
      Object.fromEntries(after.map((sprint) => [sprint.id, lists[sprint.id] ?? []])),
    );
    if (event.item === null && event.id === this.timeboxSprintId()) {
      this.closeTimebox();
    }
  }

  private loadFailed(error: unknown): void {
    this.sprintsLoading.set(false);
    this.loading.set(false);
    this.failed.set(true);
    this.failureCode.set(apiError(error).code);
  }

  private showSprintOf(storyId: number, count: number): void {
    const index = this.sprints().findIndex((sprint) =>
      this.storiesOf(sprint).some((story) => story.id === storyId),
    );
    const start = this.start();
    if (index < 0 || (index >= start && index < start + count)) {
      return;
    }
    this.pageStart.set(index < start ? index : index - count + 1);
  }

  /** The running (else next waiting) sprint opens the page, as the first visible column. */
  private revealCurrentSprint(): void {
    const sprints = this.sprints();
    const index = sprints.findIndex((sprint) => sprint.state === 'IN_PROGRESS');
    const target = index >= 0 ? index : sprints.findIndex((sprint) => sprint.state === 'WAIT');
    this.pageStart.set(target >= 0 ? target : 0);
  }

  private defaultRelease(releases: Release[]): Release | null {
    return (
      releases.find((release) => release.state === 'IN_PROGRESS') ??
      releases.find((release) => release.state === 'WAIT') ??
      releases[releases.length - 1] ??
      null
    );
  }

  private nextDay(iso: string): string {
    return TuiDay.jsonParse(iso).append({ day: 1 }).toJSON();
  }

  private notify(key: string, params?: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private fail(error: unknown): void {
    const message = errorMessage(this.transloco, apiError(error));
    this.announcement.set(message);
    this.notifications.open(message, { appearance: 'negative' }).subscribe();
  }
}
