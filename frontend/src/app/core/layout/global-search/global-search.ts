// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { tuiIsElementEditable } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiInput,
  TuiLoader,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiChip, TuiSegmented } from '@taiga-ui/kit';
import {
  Observable,
  catchError,
  debounceTime,
  filter,
  map,
  merge,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import {
  BadgeAppearance,
  FeatureState,
  StoryState,
  featureStateAppearance,
  storyStateAppearance,
} from '../../../model/backlog';
import {
  SEARCH_GROUPS,
  SEARCH_GROUP_TYPES,
  SearchGroupKey,
  SearchHit,
  SearchItemType,
  SearchResults,
  SearchScope,
} from '../../../model/search';
import { TaskState, taskStateAppearance } from '../../../model/task';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { NoteTags } from '../../../shared/note-tags/note-tags';
import { PopupLabel } from '../../../shared/popup-label/popup-label';
import { apiError } from '../../api-error';
import { ProjectContext } from '../../project/project-context';
import { SearchApi } from '../../global-search/search-api';
import { SearchLink, searchLink } from '../../global-search/search-link';
import { MIN_SEARCH_LENGTH, SEARCH_DEBOUNCE_MS } from '../../search';

/** The keyboard shortcut focusing the field (legacy had none; `/` as in GitLab and GitHub). */
export const SEARCH_SHORTCUT = '/';

const SEARCH_DROPDOWN_MAX_HEIGHT = 672;

/** A group's next page, read by its "more" button, is this many pages past the ones shown. */
type ShownPages = Record<SearchGroupKey, number>;

type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'failed'; message: 'search.failed' | 'search.timeout' }
  | { kind: 'done'; results: SearchResults; shown: ShownPages };

interface SearchRequest {
  term: string;
  type: SearchItemType | undefined;
  projectId: number | undefined;
}

/** The type filter of the panel, in its order; undefined is every type. */
const TYPE_FILTERS: readonly (SearchItemType | undefined)[] = [
  undefined,
  ...SEARCH_GROUPS.map((key) => SEARCH_GROUP_TYPES[key]),
];

interface StateBadge {
  key: string;
  appearance: BadgeAppearance;
}

interface ResultRow {
  hit: SearchHit;
  link: SearchLink;
  label: string;
  excerpt: string | null;
  /** Null for a page, which has no state. */
  badge: StateBadge | null;
}

interface ResultGroup {
  key: SearchGroupKey;
  rows: ResultRow[];
  more: boolean;
}

/**
 * Global search of the header (legacy search field of the top bar, U.13): stories, tasks,
 * features and documentation pages of every project the user can read, grouped by type, each
 * opening its details (or the page) through its link. In a project below 100rem the field is a search icon that widens over the navigation
 * while it is in use, so the project tabs keep their room.
 */
@Component({
  imports: [
    AppTheme,
    FormsModule,
    NoteTags,
    PopupLabel,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiChip,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiInput,
    TuiLoader,
    TuiSegmented,
    TuiTextfield,
    TuiTitle,
  ],
  selector: 'kn-global-search',
  styleUrl: './global-search.scss',
  templateUrl: './global-search.html',
  host: {
    '[class.expanded]': 'expanded()',
    '(document:keydown)': 'onShortcut($event)',
  },
})
export class GlobalSearch {
  private readonly api = inject(SearchApi);
  private readonly context = inject(ProjectContext);
  private readonly injector = inject(Injector);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  private readonly toggle = viewChild.required<ElementRef<HTMLElement>>('toggle');
  private readonly filters = viewChild<unknown, ElementRef<HTMLElement>>('filters', {
    read: ElementRef,
  });
  private readonly results = viewChild<unknown, ElementRef<HTMLElement>>('results', {
    read: ElementRef,
  });

  protected readonly shortcut = SEARCH_SHORTCUT;
  protected readonly minLength = MIN_SEARCH_LENGTH;
  /** Four groups of five rows: Taiga's 400px default hid the pages group (Taiga still fits it to the viewport). */
  protected readonly maxHeight = SEARCH_DROPDOWN_MAX_HEIGHT;
  protected readonly query = signal('');
  protected readonly open = signal(false);
  private readonly focused = signal(false);
  /** Set by the icon or the shortcut until the widened field has the focus. */
  private readonly opening = signal(false);
  private readonly attempt = signal(0);
  /**
   * A result was chosen and its navigation is running: the focus Taiga gives back to the field
   * when the list closes must not reopen it (the shell may change under it, e.g. into a project).
   */
  private picked = false;
  protected readonly expanded = computed(() => this.focused() || this.open() || this.opening());
  protected readonly term = computed(() => this.query().trim());
  protected readonly tooShort = computed(() => this.term().length < MIN_SEARCH_LENGTH);
  protected readonly failure = computed(() => {
    const state = this.state();
    return state.kind === 'failed' ? state.message : 'search.failed';
  });

  protected readonly typeFilters = TYPE_FILTERS;
  protected readonly type = signal<SearchItemType | undefined>(undefined);
  protected readonly typeIndex = computed(() => TYPE_FILTERS.indexOf(this.type()));
  /** The project the user is in, offered as a filter; outside a project every readable one is searched. */
  protected readonly project = computed(() => this.context.project());
  protected readonly here = signal(false);
  protected readonly filtered = computed(() => this.type() !== undefined || this.here());
  private readonly request = computed<SearchRequest>(() => ({
    term: this.term(),
    type: this.type(),
    projectId: this.here() ? this.project()?.id : undefined,
  }));
  /** The group whose next page is being read, and the group whose last read failed. */
  protected readonly loadingMore = signal<SearchGroupKey | null>(null);
  protected readonly moreFailed = signal<SearchGroupKey | null>(null);

  protected readonly state = signal<SearchState>({ kind: 'idle' });
  protected readonly groups = computed<ResultGroup[]>(() => {
    const state = this.state();
    if (state.kind !== 'done') {
      return [];
    }
    return SEARCH_GROUPS.map((key) => ({
      key,
      rows: state.results[key].items.map(row),
      more: state.results[key].more,
    })).filter((group) => group.rows.length > 0);
  });
  protected readonly count = computed(() =>
    this.groups().reduce((total, group) => total + group.rows.length, 0),
  );

  constructor() {
    const requests = toObservable(this.request).pipe(debounceTime(SEARCH_DEBOUNCE_MS));
    const retries = toObservable(this.attempt).pipe(map(() => this.request()));
    merge(requests, retries)
      .pipe(
        switchMap((request) => this.read(request)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.settle());
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    if (value.trim().length >= MIN_SEARCH_LENGTH) {
      this.open.set(true);
    } else {
      this.state.set({ kind: 'idle' });
    }
  }

  protected onFocus(): void {
    this.focused.set(true);
    if (!this.tooShort() && !this.picked) {
      this.open.set(true);
    }
  }

  protected onBlur(): void {
    this.focused.set(false);
  }

  protected onOpenChange(open: boolean): void {
    this.open.set(open && !this.picked);
  }

  /** Escape with the list closed clears the field, then leaves it (Taiga closes an open list). */
  protected onEscape(): void {
    if (this.open()) {
      return;
    }
    if (this.query() !== '') {
      this.onQuery('');
    } else {
      this.leave();
    }
  }

  /**
   * Down from the field goes to the first result: Taiga's dropdown would focus the first focusable
   * element of the panel, the type filter above the results.
   */
  protected onArrowDown(event: Event): void {
    if (this.open()) {
      this.focusIn(this.results(), '[tuiOption]', event);
    }
  }

  /** Shows the field (the icon hides it in a project) and moves the focus into it. */
  protected expand(): void {
    this.opening.set(true);
    afterNextRender(
      () => {
        this.input().nativeElement.focus();
        this.opening.set(false);
      },
      { injector: this.injector },
    );
  }

  protected selectType(index: number): void {
    this.type.set(TYPE_FILTERS[index]);
  }

  /** The reset button goes away with the empty answer: the focus moves to the "All" filter. */
  protected clearFilters(): void {
    this.type.set(undefined);
    this.here.set(false);
    this.focusAfterRender(this.filters, 'button[aria-pressed="true"]');
  }

  private focusAfterRender(
    root: () => ElementRef<HTMLElement> | undefined,
    selector: string,
  ): void {
    afterNextRender(() => root()?.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  /** Down from the filters goes back to the first result. */
  protected toFirstResult(event: Event): void {
    this.focusIn(this.results(), '[tuiOption]', event);
  }

  /** Up from the first result goes to the active type filter (the panel's other controls follow with Tab). */
  protected toFilters(event: Event): void {
    const first = this.results()?.nativeElement.querySelector('[tuiOption]');
    if (document.activeElement === first) {
      this.focusIn(this.filters(), 'button[aria-pressed="true"]', event);
    }
  }

  private focusIn(root: ElementRef<HTMLElement> | undefined, selector: string, event: Event): void {
    const target = root?.nativeElement.querySelector<HTMLElement>(selector);
    if (!target) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    target.focus();
  }

  protected toggleHere(): void {
    this.here.update((here) => !here);
  }

  /** Reads the next page of one group and appends it; the other groups stay as they are. */
  protected showMore(key: SearchGroupKey): void {
    const state = this.state();
    if (state.kind !== 'done' || this.loadingMore()) {
      return;
    }
    const request = this.request();
    const scope: SearchScope = {
      type: SEARCH_GROUP_TYPES[key],
      page: state.shown[key],
      ...(request.projectId === undefined ? {} : { projectId: request.projectId }),
    };
    this.loadingMore.set(key);
    this.moreFailed.set(null);
    this.api.search(request.term, scope).subscribe({
      next: (page) => {
        this.loadingMore.set(null);
        const current = this.state();
        if (current.kind !== 'done' || current !== state) {
          return;
        }
        const group = current.results[key];
        const firstNew = page[key].items[0];
        this.state.set({
          kind: 'done',
          results: {
            ...current.results,
            [key]: { items: [...group.items, ...page[key].items], more: page[key].more },
          },
          shown: { ...current.shown, [key]: current.shown[key] + 1 },
        });
        // The More option the focus was on may be gone: the focus goes to the first item it added.
        if (firstNew) {
          this.focusAfterRender(this.results, `[data-hit="${firstNew.type}-${firstNew.id}"]`);
        }
      },
      error: () => {
        this.loadingMore.set(null);
        this.moreFailed.set(key);
      },
    });
  }

  protected retry(): void {
    this.attempt.update((value) => value + 1);
  }

  /** A result was chosen: its link navigates; the list closes and the field gives up the focus. */
  protected chosen(): void {
    this.picked = true;
    this.open.set(false);
    this.input().nativeElement.blur();
  }

  /** After the chosen result's navigation, the field gives up a focus it got back meanwhile. */
  private settle(): void {
    if (!this.picked) {
      return;
    }
    afterNextRender(
      () => {
        this.picked = false;
        this.open.set(false);
        const input = this.input().nativeElement;
        if (document.activeElement === input) {
          input.blur();
        }
      },
      { injector: this.injector },
    );
  }

  protected onShortcut(event: KeyboardEvent): void {
    const target = event.target;
    if (
      event.key !== SEARCH_SHORTCUT ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.defaultPrevented ||
      (target instanceof Element && tuiIsElementEditable(target as HTMLElement))
    ) {
      return;
    }
    event.preventDefault();
    this.expand();
  }

  /** Leaves the field; where it folds back into the icon, the icon takes the focus. */
  private leave(): void {
    this.input().nativeElement.blur();
    afterNextRender(
      () => {
        const toggle = this.toggle().nativeElement;
        if (toggle.getClientRects().length > 0) {
          toggle.focus();
        }
      },
      { injector: this.injector },
    );
  }

  private read(request: SearchRequest): Observable<SearchState> {
    if (request.term.length < MIN_SEARCH_LENGTH) {
      return of<SearchState>({ kind: 'idle' });
    }
    const scope: SearchScope = {
      ...(request.type === undefined ? {} : { type: request.type }),
      ...(request.projectId === undefined ? {} : { projectId: request.projectId }),
    };
    this.moreFailed.set(null);
    return this.api.search(request.term, scope).pipe(
      map((results): SearchState => ({ kind: 'done', results, shown: FIRST_PAGES })),
      startWith<SearchState>({ kind: 'loading' }),
      catchError((error: unknown) =>
        of<SearchState>({
          kind: 'failed',
          message: apiError(error).code === 'SEARCH_TIMEOUT' ? 'search.timeout' : 'search.failed',
        }),
      ),
    );
  }
}

const FIRST_PAGES: ShownPages = { stories: 1, tasks: 1, features: 1, pages: 1 };

function row(hit: SearchHit): ResultRow {
  return {
    hit,
    link: searchLink(hit),
    label: hit.reference,
    excerpt: hit.excerpt,
    badge: stateBadge(hit),
  };
}

function stateBadge(hit: SearchHit): StateBadge | null {
  switch (hit.type) {
    case 'STORY':
      return {
        key: `backlog.state.${hit.state}`,
        appearance: storyStateAppearance(hit.state as StoryState),
      };
    case 'TASK':
      return {
        key: `board.state.${hit.state}`,
        appearance: taskStateAppearance(hit.state as TaskState),
      };
    case 'FEATURE':
      return {
        key: `backlog.featureState.${hit.state}`,
        appearance: featureStateAppearance(hit.state as FeatureState),
      };
    case 'DOC_PAGE':
      return null;
  }
}
