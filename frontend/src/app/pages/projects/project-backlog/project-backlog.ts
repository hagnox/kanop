// SPDX-License-Identifier: AGPL-3.0-only
import { RouterLink } from '@angular/router';
import {
  Component,
  ElementRef,
  Injector,
  WritableSignal,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  type TuiHintDirection,
  TuiHintDescribe,
  TuiIcon,
  TuiInput,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { filter, forkJoin } from 'rxjs';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { apiError, errorMessage } from '../../../core/api-error';
import { ActorApi } from '../../../core/backlog/actor-api';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { moveItem, rankOfIndex } from '../../../core/backlog/rank';
import { StoryApi } from '../../../core/backlog/story-api';
import { STORY_PARAM, linkDetail } from '../../../core/details/detail-link';
import { neighbourOf } from '../../../core/details/neighbour';
import { CreateActions } from '../../../core/layout/create-actions/create-actions';
import { applyChange, byRank } from '../../../core/events/live-order';
import { liveFeed } from '../../../core/events/live-feed';
import { restoreFocus } from '../../../core/focus';
import { currentMemberIds } from '../../../core/project/current-member-ids';
import { ProjectContext } from '../../../core/project/project-context';
import { Actor } from '../../../model/actor';
import {
  BACKLOG_VIEW_FILTERS,
  BACKLOG_VIEWS,
  BacklogView,
  Feature,
  STORY_TYPES,
  Story,
  StoryFilters,
  StoryState,
  StoryType,
} from '../../../model/backlog';
import { KanopEvent } from '../../../model/event';
import { openStoryCreateDialog } from '../story-create-dialog/story-create-dialog';
import { IssueImportData, IssueImportDialog } from '../issue-import-dialog/issue-import-dialog';
import { importSummary } from '../../../core/scm/issue-import';
import { IssueImportResult } from '../../../model/scm';
import { STORY_TABS, StoryDetail, StoryTab } from '../story-detail/story-detail';
import { DetailsDrawer } from '../../../shared/details-drawer/details-drawer';
import { SelectStart } from '../../../shared/select-start/select-start';
import { RevealSelected } from '../../../shared/reveal-selected/reveal-selected';
import { StoryList, StoryListView, StoryMove, StorySelect } from '../story-list/story-list';
import { StoryBulk } from '../story-bulk/story-bulk';
import { openPokerVotes } from '../../../core/poker/open-votes';
import { DISPLAY_MODES, storedDisplayMode } from '../../../core/layout/display-mode';
import { DisplayModeSwitch } from '../../../shared/display-mode-switch/display-mode-switch';
import { MemberFilter, distinctUsers } from '../../../shared/member-filter/member-filter';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageMenu } from '../../../shared/page-header/page-menu';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { PageSearch } from '../../../shared/page-search/page-search';
import { SavedFilters } from './saved-filters/saved-filters';
import { backlogPrintLink } from '../../../core/print/print-links';
import {
  BACKLOG_VIEW_PARAM,
  filterStories,
  hasStoryFilters,
  STORY_FILTER_KEYS,
  storyFilterParams,
  storyFiltersFromParams,
} from '../../../core/backlog/story-filters';
import { bindQueryState } from '../../../core/details/query-state';

/** States each window lists (the server's buckets and filters); All lists every story. */
const VIEW_STATES: Record<BacklogView, readonly StoryState[] | null> = {
  sandbox: ['SUGGESTED'],
  backlog: ['ACCEPTED', 'ESTIMATED'],
  done: ['DONE'],
  all: null,
};

/** Window showing a story opened from a link: its ranked window, else Done or All. */
export function viewOf(story: Story): BacklogView {
  return BACKLOG_VIEWS.find((view) => VIEW_STATES[view]?.includes(story.state)) ?? 'all';
}

function inView(view: BacklogView): (story: Story) => boolean {
  const states = VIEW_STATES[view];
  return (story) => states === null || states.includes(story.state);
}

export function totalEffort(stories: Story[]): number {
  return Math.round(stories.reduce((sum, story) => sum + (story.effort ?? 0), 0) * 100) / 100;
}

@Component({
  imports: [
    MemberFilter,
    PageHeader,
    PageMenu,
    RouterLink,
    PageSearch,
    SavedFilters,
    PageToolbar,
    TuiDataList,
    LocalizedNumberPipe,
    DisplayModeSwitch,
    StoryBulk,
    FormsModule,
    StoryDetail,
    DetailsDrawer,
    RevealSelected,
    StoryList,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    SelectStart,
    TuiHint,
    TuiHintDescribe,
    TuiIcon,
    TuiInput,
    TuiNotification,
    TuiSelect,
    TuiSkeleton,
  ],
  selector: 'kn-project-backlog',
  styleUrl: './project-backlog.scss',
  templateUrl: './project-backlog.html',
})
export class ProjectBacklog {
  private readonly stories = inject(StoryApi);
  private readonly featureApi = inject(FeatureApi);
  private readonly actorApi = inject(ActorApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly context = inject(ProjectContext);

  protected readonly views = BACKLOG_VIEWS;
  protected readonly view = signal<BacklogView>('sandbox');

  protected readonly modes = DISPLAY_MODES;
  protected readonly mode = storedDisplayMode('backlog', DISPLAY_MODES, 'small');

  protected readonly sandbox = signal<Story[]>([]);
  protected readonly backlog = signal<Story[]>([]);
  protected readonly done = signal<Story[]>([]);
  protected readonly all = signal<Story[]>([]);
  private readonly lists: Record<BacklogView, WritableSignal<Story[]>> = {
    sandbox: this.sandbox,
    backlog: this.backlog,
    done: this.done,
    all: this.all,
  };
  protected readonly features = signal<Feature[]>([]);
  protected readonly actors = signal<Actor[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly selectedId = signal<number | null>(null);
  /** Multi-selection shown in the bulk view; at least two stories. */
  protected readonly bulkIds = signal<number[]>([]);
  private anchorId: number | null = null;
  protected readonly bulkStories = computed(() => {
    const ids = this.bulkIds();
    return this.shown().filter((story) => ids.includes(story.id));
  });
  /** Story fetched for a link, handed to the drawer so it is not fetched twice. */
  protected readonly linkedStory = signal<Story | null>(null);
  private readonly detail = viewChild(StoryDetail);
  protected readonly placeholders = [1, 2, 3, 4, 5];
  protected readonly detailTab = signal<StoryTab>('details');
  private readonly storyLink = linkDetail(STORY_PARAM, {
    notFound: 'STORY_NOT_FOUND',
    tabs: STORY_TABS,
    tab: this.detailTab,
  });
  protected readonly detailFocus = signal(false);

  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  /** Changes of others; the lists' reads and the drags hold them (see `liveFeed`). */
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.receive(event),
    reset: () => this.refresh(),
  });
  private readonly readLists = this.live.latest();
  protected readonly pokerVotes = openPokerVotes(this.projectId);
  private readonly writeRank = this.live.latestWrite(this.readLists, () => this.refresh());
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly allStories = computed(() => [...this.sandbox(), ...this.backlog()]);

  protected readonly adminOnArchived = computed(() => this.archived() && this.context.canWrite());
  protected readonly canCreateStory = this.context.canCreateStory;
  protected readonly canManageBacklog = this.context.canManageBacklog;
  /** Issue import: Product Owner or Scrum Master (backend `poOrSmWritable`). */
  protected readonly canImportIssues = this.context.canPlan;
  /** Sharing a saved filter: Product Owner or Scrum Master (backend `isPoOrSm`). */
  protected readonly canShareFilters = this.context.canPlan;

  protected readonly types = STORY_TYPES;
  protected readonly search = signal('');
  protected readonly featureFilter = signal<number | null>(null);
  protected readonly typeFilter = signal<StoryType | null>(null);
  protected readonly tagFilter = signal<string | null>(null);
  protected readonly creatorFilter = signal<readonly number[]>([]);
  protected readonly actorFilter = signal<number | null>(null);
  /** Tags carried by the loaded stories, offered by the tag filter. */
  protected readonly storyTags = computed(() =>
    [...new Set(this.allStories().flatMap((story) => story.tags))].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    ),
  );
  protected readonly filtering = computed(() => hasStoryFilters(this.filters()));
  protected readonly filters = computed<StoryFilters>(() => ({
    search: this.search(),
    featureId: this.featureFilter(),
    type: this.typeFilter(),
    tag: this.tagFilter(),
    creatorIds: this.creatorFilter(),
    actorId: this.actorFilter(),
  }));
  protected readonly printLink = computed(() => backlogPrintLink(this.context.key() ?? ''));
  /** The print page gets the view and the filters, so it prints the stories on screen. */
  protected readonly printQuery = computed(() => ({
    [BACKLOG_VIEW_PARAM]: this.view(),
    ...storyFilterParams(this.filters()),
  }));
  private readonly viewStories = computed(() => this.storiesOf(this.view()));
  protected readonly currentMembers = currentMemberIds();
  protected readonly creators = computed(() =>
    distinctUsers(this.viewStories().map((story) => story.creator)),
  );
  protected readonly shown = computed(() =>
    filterStories(this.viewStories(), this.pkey(), this.filters()),
  );
  protected readonly bucket = computed(() => this.view().toUpperCase() as StoryListView);
  protected readonly shownPoints = computed(() => totalEffort(this.shown()));
  protected readonly noMatch = computed(
    () => this.shown().length === 0 && this.viewStories().length > 0,
  );
  /** Only the ranked windows (Sandbox, Backlog) reorder, and only without a filter, as in legacy. */
  protected readonly canReorder = computed(
    () =>
      this.canManageBacklog() &&
      !this.filtering() &&
      (this.view() === 'sandbox' || this.view() === 'backlog'),
  );
  /** Value hints of the filters open above them, clear of the "Clear filters" row below. */
  protected readonly hintAbove: TuiHintDirection[] = ['top', 'top-end', 'top-start'];
  protected readonly featureIds = computed(() => this.features().map((feature) => feature.id));
  protected readonly actorIds = computed(() => this.actors().map((actor) => actor.id));
  protected readonly actorLabel = (id: number): string =>
    this.actors().find((actor) => actor.id === id)?.name ?? `#${id}`;
  protected readonly featureLabel = (id: number): string =>
    this.features().find((feature) => feature.id === id)?.name ?? `#${id}`;
  protected readonly typeLabel = (type: StoryType): string =>
    this.transloco.translate(`backlog.type.${type}`);

  constructor() {
    bindQueryState({
      keys: [BACKLOG_VIEW_PARAM, ...STORY_FILTER_KEYS],
      params: () => ({
        // The Sandbox, shown by default, is left out of the URL.
        [BACKLOG_VIEW_PARAM]: this.view() === 'sandbox' ? null : this.view(),
        ...storyFilterParams(this.filters()),
      }),
      apply: (params) => {
        const view = params.get(BACKLOG_VIEW_PARAM);
        this.view.set(BACKLOG_VIEWS.find((name) => name === view) ?? 'sandbox');
        this.applyFilters(storyFiltersFromParams(params));
      },
    });
    inject(CreateActions)
      .created.pipe(
        filter((id) => id === 'story'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.showCreatedStory());
    effect(() => {
      this.view();
      untracked(() => this.bulkIds.set([]));
    });
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => this.load(id, true));
      }
    });
    effect(() => {
      const projectId = this.projectId();
      const id = this.storyLink.id();
      if (projectId !== null) {
        untracked(() => this.followLink(projectId, id));
      }
    });
  }

  /**
   * Changes made elsewhere (other users, other tabs, the CLI) go into every window, in rank
   * order; the filters apply to the result, so a story that stops matching leaves the list.
   */
  private receive(event: KanopEvent): void {
    if (event.entity === 'story') {
      for (const view of this.views) {
        this.lists[view].update((stories) =>
          applyChange(stories, event, { belongs: inView(view), order: byRank }),
        );
      }
    } else if (event.entity === 'feature') {
      this.features.update((features) => applyChange(features, event, { order: byRank }));
    }
  }

  /** The URL changed (a link, Back, Forward): the panel shows the story it names, or closes. */
  private followLink(projectId: number, id: number | null): void {
    if (id === null) {
      if (this.selectedId() !== null) {
        this.hideStory();
      }
    } else if (this.selectedId() !== id) {
      this.openLinkedStory(projectId, id);
    }
  }

  /**
   * Mail links carry the story id. The story may be planned or done, outside the loaded lists,
   * so it is fetched on its own before the drawer opens.
   */
  private openLinkedStory(projectId: number, id: number): void {
    this.storyLink.resolve(id, this.stories.get(projectId, id), (story) =>
      this.select(story.id, () => {
        this.bulkIds.set([]);
        this.linkedStory.set(story);
        this.view.set(viewOf(story));
      }),
    );
  }

  protected storiesOf(view: BacklogView): Story[] {
    return this.lists[view]();
  }

  protected applyFilters(filters: StoryFilters): void {
    this.search.set(filters.search);
    this.featureFilter.set(filters.featureId);
    this.typeFilter.set(filters.type);
    this.tagFilter.set(filters.tag ?? null);
    this.creatorFilter.set(filters.creatorIds ?? []);
    this.actorFilter.set(filters.actorId ?? null);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.featureFilter.set(null);
    this.typeFilter.set(null);
    this.tagFilter.set(null);
    this.creatorFilter.set([]);
    this.actorFilter.set(null);
  }

  protected retry(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, true);
    }
  }

  protected openStory(story: Story): void {
    if (this.pokerVotes.has(story.id)) {
      this.detailTab.set('poker');
    }
    this.bulkIds.set([]);
    this.anchorId = story.id;
    this.select(story.id, () => {
      this.linkedStory.set(null);
      this.storyLink.open(story.id);
    });
  }

  /** Switches the drawer to a story once unsaved edits of the current one may be discarded. */
  private select(id: number, before: () => void): void {
    const apply = () => {
      before();
      this.selectedId.set(id);
    };
    const detail = this.detail();
    if (!detail || this.selectedId() === id) {
      apply();
      return;
    }
    detail.confirmDiscard().subscribe(apply);
  }

  protected selectStories({ story, mode }: StorySelect): void {
    const ids = this.shown().map((item) => item.id);
    const current =
      this.bulkIds().length > 0
        ? this.bulkIds()
        : [this.selectedId()].filter((id): id is number => id !== null);
    let next: number[];
    if (mode === 'range' && this.anchorId !== null && ids.includes(this.anchorId)) {
      const [from, to] = [ids.indexOf(this.anchorId), ids.indexOf(story.id)].sort((a, b) => a - b);
      next = [...new Set([...current, ...ids.slice(from, to + 1)])];
    } else {
      next = current.includes(story.id)
        ? current.filter((id) => id !== story.id)
        : [...current, story.id];
      this.anchorId = story.id;
    }
    const apply = () => {
      if (next.length >= 2) {
        this.selectedId.set(null);
        this.storyLink.drop();
        this.bulkIds.set(next);
      } else {
        this.bulkIds.set([]);
        const single = this.shown().find((item) => item.id === next[0]);
        if (single) {
          this.openStory(single);
        } else {
          this.closeStory();
        }
      }
    };
    const detail = this.detail();
    if (detail && next.length >= 2) {
      detail.confirmDiscard().subscribe(apply);
    } else {
      apply();
    }
  }

  protected clearBulk(): void {
    this.bulkIds.set([]);
  }

  protected neighbour(step: -1 | 1): Story | null {
    return neighbourOf([this.shown()], this.selectedId(), step);
  }

  protected openNeighbour(step: -1 | 1): void {
    const story = this.neighbour(step);
    if (story) {
      this.openStory(story);
    }
  }

  protected closeStory(): void {
    this.hideStory();
    this.storyLink.close();
  }

  private hideStory(): void {
    this.selectedId.set(null);
    this.detailFocus.set(false);
    this.linkedStory.set(null);
  }

  /** A deleted story leaves no history entry to come back to. */
  protected onStoryDeleted(): void {
    this.hideStory();
    this.storyLink.drop();
    this.refresh();
  }

  protected refresh(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, false);
    }
  }

  protected createStory(): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    openStoryCreateDialog(this.dialogs, this.transloco, {
      projectId: id,
      pkey: this.pkey(),
      features: this.features(),
      stories: this.allStories(),
    }).subscribe((story) => {
      this.showCreatedStory();
      this.notify('backlog.create.success', { id: `${this.pkey()}-${story.uid}` });
    });
  }

  private showCreatedStory(): void {
    this.view.set('sandbox');
    this.refresh();
  }

  protected importIssues(): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    this.dialogs
      .open<IssueImportResult[]>(new PolymorpheusComponent(IssueImportDialog), {
        label: this.transloco.translate('backlog.import.title'),
        size: 'l',
        data: { projectId: id, pkey: this.pkey() } satisfies IssueImportData,
      })
      .subscribe((results) => {
        this.view.set('sandbox');
        this.refresh();
        const summary = importSummary(this.transloco, results);
        this.notifications
          .open(summary.text, { label: summary.label, appearance: summary.appearance })
          .subscribe();
      });
  }

  protected moveStory(move: StoryMove): void {
    const id = this.projectId();
    const list = this.view() === 'sandbox' ? this.sandbox : this.backlog;
    const from = list().findIndex((story) => story.id === move.story.id);
    if (id === null || from < 0) {
      return;
    }
    list.set(moveItem(list(), from, move.index));
    this.keepFocus(move.focus);
    const ranked = this.stories.rank(id, move.story.id, rankOfIndex(move.index));
    this.writeRank(ranked, (ordered) => list.set(ordered)).subscribe({
      next: (ordered) => {
        this.keepFocus(move.focus);
        this.notify('backlog.announce.moved', {
          id: `${this.pkey()}-${move.story.uid}`,
          position: String(move.index + 1),
          total: String(ordered.length),
        });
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
    this.readLists(
      forkJoin({
        sandbox: this.stories.list(projectId, BACKLOG_VIEW_FILTERS.sandbox),
        backlog: this.stories.list(projectId, BACKLOG_VIEW_FILTERS.backlog),
        done: this.stories.list(projectId, BACKLOG_VIEW_FILTERS.done),
        all: this.stories.list(projectId, BACKLOG_VIEW_FILTERS.all),
        features: this.featureApi.list(projectId),
        actors: this.actorApi.list(projectId),
      }),
    ).subscribe({
      next: ({ sandbox, backlog, done, all, features, actors }) => {
        this.sandbox.set(sandbox);
        this.backlog.set(backlog);
        this.done.set(done);
        this.all.set(all);
        this.features.set(features);
        this.actors.set(actors);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  private keepFocus(testIds: string[] | undefined): void {
    if (testIds) {
      restoreFocus(this.injector, this.host.nativeElement, testIds);
    }
  }

  private notify(key: string, params?: Record<string, string>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error)), { appearance: 'negative' })
      .subscribe();
  }
}
