// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { Subject, catchError, map, of, switchMap, tap, timer } from 'rxjs';
import { DocApi } from '../../core/docs/doc-api';
import { spaceHome } from '../../core/docs/space-path';
import { onProjectEvents } from '../../core/events/live-events';
import { formatDateTime, formatRelative } from '../../core/i18n/date-time';
import { ProjectContext } from '../../core/project/project-context';
import { DocBacklink, DocBacklinkSource } from '../../model/doc';
import { userName } from '../../model/user';
import { ClampHint } from '../clamp-hint/clamp-hint';

/** Letter after the project key in a reference (`KAN-12`, `KAN-T7`, `KAN-F3`), as the server parses it. */
const REFERENCE_LETTER: Record<DocBacklinkSource, string> = {
  stories: '',
  tasks: 'T',
  features: 'F',
};

/** A burst of page events (a page saved twice, a subtree deleted) reads the list once. */
const LIVE_DELAY_MS = 300;

interface Request {
  projectId: number;
  source: DocBacklinkSource;
  itemId: number;
  /** A live refresh keeps the list on screen and keeps it on a failure. */
  quiet: boolean;
}

/**
 * "Documentation" tab of a story, task or feature: the pages that cite the item, in its project
 * or another readable one, kept current by the `docPage` events of the item's project.
 */
@Component({
  imports: [
    ClampHint,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-doc-backlinks',
  templateUrl: './doc-backlinks.html',
  styleUrl: './doc-backlinks.scss',
})
export class DocBacklinks {
  private readonly api = inject(DocApi);
  private readonly context = inject(ProjectContext);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly projectId = input.required<number>();
  readonly source = input.required<DocBacklinkSource>();
  readonly itemId = input.required<number>();
  /** Number of the item, for the reference shown in the empty state. */
  readonly uid = input.required<number>();
  readonly countChange = output<number>();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly pages = signal<DocBacklink[]>([]);
  protected readonly now = signal(Date.now());
  protected readonly placeholders = [1, 2, 3];
  protected readonly userName = userName;
  protected readonly projectRef = computed(() => this.context.key() ?? this.projectId());
  protected readonly reference = computed(
    () => `${this.context.project()?.pkey ?? ''}-${REFERENCE_LETTER[this.source()]}${this.uid()}`,
  );

  private readonly requests = new Subject<Request>();

  constructor() {
    this.requests
      .pipe(
        switchMap((request) =>
          (request.quiet ? timer(LIVE_DELAY_MS) : of(0)).pipe(
            tap(() => {
              if (!request.quiet) {
                this.loading.set(true);
                this.failed.set(false);
              }
            }),
            switchMap(() =>
              this.api.listBacklinks(request.projectId, request.source, request.itemId).pipe(
                map((pages) => ({ pages, request })),
                catchError(() => of({ pages: null, request })),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ pages, request }) => this.apply(pages, request.quiet));
    effect(() => {
      const request = { projectId: this.projectId(), source: this.source(), itemId: this.itemId() };
      untracked(() => this.requests.next({ ...request, quiet: false }));
    });
    // Any page created, saved, moved or deleted in the project may add or drop a citation.
    onProjectEvents(this.projectId, 'docPage', () => this.reload(true));
  }

  reload(quiet = false): void {
    this.requests.next({
      projectId: this.projectId(),
      source: this.source(),
      itemId: this.itemId(),
      quiet,
    });
  }

  protected relative(iso: string): string {
    return formatRelative(iso, this.lang(), this.now());
  }

  protected absolute(iso: string): string {
    return formatDateTime(iso, this.lang());
  }

  protected otherProject(page: DocBacklink): boolean {
    return page.projectId !== this.projectId();
  }

  protected pageLink(page: DocBacklink): (string | number)[] {
    return page.spaceKey
      ? [...spaceHome(page.spaceKey), page.id]
      : ['/projects', page.projectKey ?? '', 'docs', page.id];
  }

  private apply(pages: DocBacklink[] | null, quiet: boolean): void {
    this.loading.set(false);
    if (pages === null) {
      if (!quiet) {
        this.failed.set(true);
      }
      return;
    }
    this.failed.set(false);
    this.now.set(Date.now());
    this.pages.set(pages);
    this.countChange.emit(pages.length);
  }
}
