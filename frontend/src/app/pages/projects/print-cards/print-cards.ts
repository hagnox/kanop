// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiLink, TuiNotification } from '@taiga-ui/core';
import { TuiSegmented, TuiSkeleton } from '@taiga-ui/kit';
import { forkJoin, map, Observable, of, switchMap, throwError } from 'rxjs';
import { ActorApi } from '../../../core/backlog/actor-api';
import { backlogLink } from '../../../core/backlog/backlog-link';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { byRank } from '../../../core/events/live-order';
import { StoryApi } from '../../../core/backlog/story-api';
import {
  filterStories,
  hasStoryFilters,
  BACKLOG_VIEW_PARAM,
  storyFiltersFromParams,
} from '../../../core/backlog/story-filters';
import { TaskApi } from '../../../core/board/task-api';
import { formatDateTime } from '../../../core/i18n/date-time';
import { ReleaseApi } from '../../../core/planning/release-api';
import { SprintApi } from '../../../core/planning/sprint-api';
import { ProjectContext } from '../../../core/project/project-context';
import { ProjectPreferencesApi } from '../../../core/project/project-preferences-api';
import {
  BACKLOG_VIEW_FILTERS,
  BACKLOG_VIEWS,
  BacklogView,
  Feature,
  Story,
} from '../../../model/backlog';
import { Sprint } from '../../../model/planning';
import { Task } from '../../../model/task';
import { userName } from '../../../model/user';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { PrintStoryCard } from './print-story-card/print-story-card';
import { PrintTaskCard } from './print-task-card/print-task-card';

export type PrintScope = 'sprint' | 'backlog';
export const PRINT_CHOICES = ['all', 'stories', 'tasks'] as const;
export type PrintChoice = (typeof PRINT_CHOICES)[number];

interface PrintData {
  sprint: Sprint | null;
  releaseName: string | null;
  stories: Story[];
  tasks: Task[];
  /** Every story of the project, to name a dependency or a parent story outside the printed set. */
  storiesById: Map<number, Story>;
  features: Map<number, Feature>;
  timeZone: string | undefined;
}

/**
 * Printable cards of a sprint (its stories, then its tasks ordered by story) or of the backlog,
 * two per row on A4 landscape; the browser prints them (styles.scss hides the shell in print).
 */
@Component({
  imports: [
    PageHeader,
    PageToolbar,
    PrintStoryCard,
    PrintTaskCard,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiLink,
    TuiNotification,
    TuiSegmented,
    TuiSkeleton,
  ],
  selector: 'kn-print-cards',
  styleUrl: './print-cards.scss',
  templateUrl: './print-cards.html',
})
export class PrintCards {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly storyApi = inject(StoryApi);
  private readonly taskApi = inject(TaskApi);
  private readonly sprintApi = inject(SprintApi);
  private readonly releaseApi = inject(ReleaseApi);
  private readonly featureApi = inject(FeatureApi);
  private readonly actorApi = inject(ActorApi);
  private readonly preferencesApi = inject(ProjectPreferencesApi);
  protected readonly context = inject(ProjectContext);

  protected readonly scope: PrintScope = this.route.snapshot.data['printScope'] ?? 'sprint';
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** Emits once the active language is loaded, unlike langChanges$, so the title is never a raw key. */
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly sprintRef = computed(() => {
    const ref = this.params().get('sprint') ?? '';
    return /^[A-Za-z0-9]{1,18}$/.test(ref) ? ref : null;
  });

  /** The backlog page view whose stories are printed (`?view=`), the backlog by default. */
  protected readonly view = computed<BacklogView>(() => {
    const value = this.query().get(BACKLOG_VIEW_PARAM);
    return BACKLOG_VIEWS.find((view) => view === value) ?? 'backlog';
  });

  protected readonly choices = PRINT_CHOICES;
  protected readonly choice = computed<PrintChoice>(() => {
    const value = this.query().get('cards');
    return this.scope === 'sprint' && (value === 'stories' || value === 'tasks') ? value : 'all';
  });

  private readonly data = rxResource({
    params: () => {
      const projectId = this.context.project()?.id;
      if (projectId === undefined) {
        return undefined;
      }
      return this.scope === 'sprint'
        ? { projectId, sprintRef: this.sprintRef(), view: null }
        : { projectId, sprintRef: null, view: this.view() };
    },
    stream: ({ params }) => this.load(params.projectId, params.sprintRef, params.view),
  });

  protected readonly notFound = computed(() => {
    const error = this.data.error();
    return this.sprintRef() === null && this.scope === 'sprint'
      ? true
      : error instanceof HttpErrorResponse && error.status === 404;
  });
  protected readonly failed = computed(() => this.data.error() !== undefined && !this.notFound());
  protected readonly loaded = computed(() => (this.data.hasValue() ? this.data.value() : null));
  protected readonly sprint = computed(() => this.loaded()?.sprint ?? null);

  /** "Cards of sprint 3" or "Cards of the backlog (Sandbox)": the page heading and the sheet title. */
  protected readonly title = computed(() => {
    this.translation();
    return this.scope === 'backlog'
      ? this.transloco.translate('print.backlogTitle', {
          view: this.transloco.translate(`backlog.views.${this.view()}`),
        })
      : this.transloco.translate('print.sprintTitle', { index: this.sprint()?.index ?? '' });
  });

  /** The backlog filters passed by the backlog page, so the page prints the stories on screen. */
  private readonly filters = computed(() => storyFiltersFromParams(this.query()));
  protected readonly filtering = computed(
    () => this.scope === 'backlog' && hasStoryFilters(this.filters()),
  );
  /** Name of the filtered actor, read only when the link filters on one. */
  private readonly actorName = rxResource({
    params: () => {
      const projectId = this.context.project()?.id;
      const actorId = this.filters().actorId;
      return this.filtering() && projectId !== undefined && actorId
        ? { projectId, actorId }
        : undefined;
    },
    stream: ({ params }) =>
      this.actorApi
        .list(params.projectId)
        .pipe(map((actors) => actors.find((actor) => actor.id === params.actorId)?.name ?? null)),
  });
  /** The filters of the printed stories, named as on the backlog filter bar ("Type: Defect"). */
  protected readonly appliedFilters = computed(() => {
    this.translation();
    if (!this.filtering()) {
      return [];
    }
    const filters = this.filters();
    const data = this.loaded();
    const named = (filter: string, value: string): string =>
      this.transloco.translate('backlog.filter.valueHint', {
        filter: this.transloco.translate(filter),
        value,
      });
    const applied: string[] = [];
    const search = filters.search.trim();
    if (search !== '') {
      applied.push(named('print.filters.search', search));
    }
    if (filters.featureId !== null) {
      const feature = data?.features.get(filters.featureId)?.name;
      applied.push(named('backlog.filter.feature', feature ?? `#${filters.featureId}`));
    }
    if (filters.type !== null) {
      applied.push(
        named('backlog.filter.type', this.transloco.translate(`backlog.type.${filters.type}`)),
      );
    }
    if (filters.tag) {
      applied.push(named('backlog.filter.tag', filters.tag));
    }
    if (filters.actorId) {
      const actor = this.actorName.hasValue() ? this.actorName.value() : null;
      applied.push(named('backlog.filter.actor', actor ?? `#${filters.actorId}`));
    }
    const creatorIds = filters.creatorIds ?? [];
    if (creatorIds.length > 0) {
      const creators = new Map(
        [...(data?.storiesById.values() ?? [])]
          .map((story) => story.creator)
          .filter((user) => user !== null)
          .map((user) => [user.id, userName(user)]),
      );
      const names = creatorIds.map((id) => creators.get(id) ?? `#${id}`).join(', ');
      applied.push(named('print.filters.creators', names));
    }
    return applied;
  });
  protected readonly stories = computed(() => {
    const stories = this.choice() === 'tasks' ? [] : (this.loaded()?.stories ?? []);
    return this.scope === 'backlog'
      ? filterStories(stories, this.context.key() ?? '', this.filters())
      : stories;
  });
  protected readonly tasks = computed(() =>
    this.choice() === 'stories' ? [] : (this.loaded()?.tasks ?? []),
  );
  protected readonly empty = computed(
    () => this.loaded() !== null && this.stories().length === 0 && this.tasks().length === 0,
  );
  /** A sprint with neither story nor task: switching between stories and tasks would not help. */
  protected readonly nothing = computed(() => {
    const data = this.loaded();
    return data === null || (data.stories.length === 0 && data.tasks.length === 0);
  });
  /** Where the user came from, to go back when there is nothing to print. */
  protected readonly backLink = computed(() => {
    const key = this.context.key() ?? '';
    return this.scope === 'backlog'
      ? backlogLink(key, { filters: this.filters(), view: this.view() })
      : { commands: ['/projects', key, 'planning'], queryParams: {} };
  });

  /** When the page was opened, in the project time zone: printed above the cards. */
  protected readonly printedAt = computed(() => {
    const data = this.loaded();
    return data === null
      ? ''
      : formatDateTime(new Date().toISOString(), this.lang(), data.timeZone);
  });

  protected readonly emptyKey = computed(() => {
    if (this.scope === 'backlog') {
      return this.filtering() ? 'print.empty.filtered' : 'print.empty.backlog';
    }
    return this.choice() === 'all' ? 'print.empty.sprint' : `print.empty.${this.choice()}`;
  });

  protected feature(story: Story): Feature | null {
    return story.featureId === null ? null : (this.loaded()?.features.get(story.featureId) ?? null);
  }

  protected story(id: number | null): Story | null {
    return id === null ? null : (this.loaded()?.storiesById.get(id) ?? null);
  }

  protected choose(index: number): void {
    const cards = PRINT_CHOICES[index] ?? 'all';
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { cards: cards === 'all' ? null : cards },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected retry(): void {
    this.data.reload();
  }

  protected print(): void {
    window.print();
  }

  private load(
    projectId: number,
    sprintRef: string | null,
    view: BacklogView | null,
  ): Observable<PrintData> {
    const shared = forkJoin({
      all: this.storyApi.list(projectId),
      features: this.featureApi.list(projectId),
      timeZone: this.preferencesApi.get(projectId).pipe(map((prefs) => prefs.effectiveTimeZone)),
    });
    if (view === 'all') {
      return shared.pipe(map((data) => this.assemble(data, null, null, data.all, [])));
    }
    if (view !== null) {
      return forkJoin({
        shared,
        stories: this.storyApi.list(projectId, BACKLOG_VIEW_FILTERS[view]),
      }).pipe(map(({ shared, stories }) => this.assemble(shared, null, null, stories, [])));
    }
    if (sprintRef === null) {
      return throwError(() => new Error('No sprint in the URL'));
    }
    return this.sprintApi.get(projectId, sprintRef).pipe(
      switchMap((sprint) =>
        forkJoin({
          shared,
          tasks: this.taskApi.listBySprint(projectId, sprint.id),
          releases: this.releaseApi.list(projectId),
          sprint: of(sprint),
        }),
      ),
      map(({ shared, tasks, releases, sprint }) =>
        this.assemble(
          shared,
          sprint,
          releases.find((release) => release.id === sprint.releaseId)?.name ?? null,
          shared.all.filter((story) => story.sprintId === sprint.id),
          tasks,
        ),
      ),
    );
  }

  private assemble(
    shared: { all: Story[]; features: Feature[]; timeZone: string },
    sprint: Sprint | null,
    releaseName: string | null,
    stories: Story[],
    tasks: Task[],
  ): PrintData {
    const storiesById = new Map(shared.all.map((story) => [story.id, story]));
    return {
      sprint,
      releaseName,
      stories: [...stories].sort(byRank),
      tasks: sortTasks(tasks, storiesById),
      storiesById,
      features: new Map(shared.features.map((feature) => [feature.id, feature])),
      timeZone: shared.timeZone || undefined,
    };
  }
}

/** Tasks without a story (urgent, recurrent) first, then by the rank of their story, then their own. */
export function sortTasks(tasks: Task[], stories: Map<number, Story>): Task[] {
  const storyRank = (task: Task): number =>
    task.storyId === null ? -1 : (stories.get(task.storyId)?.rank ?? Number.MAX_SAFE_INTEGER);
  return [...tasks].sort((a, b) => storyRank(a) - storyRank(b) || byRank(a, b));
}
