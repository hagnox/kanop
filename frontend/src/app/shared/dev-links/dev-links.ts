// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { TaskApi } from '../../core/board/task-api';
import { formatDateTime, formatRelative } from '../../core/i18n/date-time';
import { ProjectContext } from '../../core/project/project-context';
import {
  CI_BADGE,
  DEV_LINK_KIND_ICON,
  DevLinkGroup,
  devLinkBadge,
  devLinkKey,
  devLinkTitle,
  groupDevLinks,
  safeUrl,
} from '../../core/scm/dev-links';
import { referenceOf } from '../../core/scm/reference';
import { ScmApi } from '../../core/scm/scm-api';
import { userName } from '../../model/user';
import { DevLink, FORGE_ICON, ScmSettings } from '../../model/scm';
import { ClampHint } from '../clamp-hint/clamp-hint';
import { UserAvatar } from '../user-avatar/user-avatar';

interface Loaded {
  links: DevLink[];
  settings: ScmSettings | null;
  /** Task uid by id, for the links of a story's tasks. */
  taskUids: ReadonlyMap<number, number>;
}

/**
 * "Development" tab of a story or a task: branches, reviews and commits found on the linked
 * repositories, grouped by kind. A story also lists the links of its tasks, tagged with the task
 * reference.
 */
@Component({
  imports: [
    ClampHint,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
    UserAvatar,
  ],
  selector: 'kn-dev-links',
  styleUrl: './dev-links.scss',
  templateUrl: './dev-links.html',
})
export class DevLinks {
  private readonly api = inject(ScmApi);
  private readonly tasks = inject(TaskApi);
  private readonly transloco = inject(TranslocoService);
  private readonly context = inject(ProjectContext);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly projectId = input.required<number>();
  readonly kind = input.required<'STORY' | 'TASK'>();
  readonly itemId = input.required<number>();
  /** Number of the story or task, for the reference shown in the empty state. */
  readonly uid = input.required<number>();

  protected readonly icon = FORGE_ICON;
  protected readonly kindIcon = DEV_LINK_KIND_ICON;
  protected readonly badge = devLinkBadge;
  protected readonly ciBadge = CI_BADGE;
  protected readonly safe = safeUrl;
  protected readonly key = devLinkKey;
  protected readonly title = devLinkTitle;
  protected readonly userName = userName;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly loaded = signal<Loaded | null>(null);
  protected readonly now = signal(Date.now());
  protected readonly placeholders = [1, 2, 3];

  protected readonly groups = computed<DevLinkGroup[]>(() =>
    groupDevLinks(this.loaded()?.links ?? []),
  );
  protected readonly reference = computed(() =>
    referenceOf(
      this.loaded()?.settings ?? null,
      this.context.project()?.pkey ?? '',
      this.kind(),
      this.uid(),
    ),
  );

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const kind = this.kind();
      const itemId = this.itemId();
      untracked(() => this.load(projectId, kind, itemId));
    });
  }

  /** Also called by the story panel after it created branches. */
  load(projectId = this.projectId(), kind = this.kind(), itemId = this.itemId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.fetch(projectId, kind, itemId).subscribe({
      next: (loaded) => {
        this.loaded.set(loaded);
        this.now.set(Date.now());
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected url(link: DevLink): string | null {
    return safeUrl(link.url);
  }

  /** The reference of the task a story-level list entry belongs to ("KAN-T7"), if any. */
  protected taskReference(link: DevLink): string | null {
    const uid = link.taskId === null ? undefined : this.loaded()?.taskUids.get(link.taskId);
    return uid === undefined
      ? null
      : referenceOf(
          this.loaded()?.settings ?? null,
          this.context.project()?.pkey ?? '',
          'TASK',
          uid,
        );
  }

  protected relative(iso: string): string {
    return formatRelative(iso, this.lang(), this.now());
  }

  protected absolute(iso: string): string {
    return formatDateTime(iso, this.lang());
  }

  private fetch(projectId: number, kind: 'STORY' | 'TASK', itemId: number): Observable<Loaded> {
    const links$ =
      kind === 'STORY'
        ? this.api.storyDevLinks(projectId, itemId)
        : this.api.taskDevLinks(projectId, itemId);
    return links$.pipe(
      switchMap((links) =>
        forkJoin({
          settings: this.settings(projectId),
          taskUids: this.taskUids(projectId, kind, itemId, links),
        }).pipe(map(({ settings, taskUids }) => ({ links, settings, taskUids }))),
      ),
    );
  }

  /** Only Product Owners and Scrum Masters may read the settings; the others get the defaults. */
  private settings(projectId: number): Observable<ScmSettings | null> {
    return this.context.canViewScmSettings()
      ? this.api.settings(projectId).pipe(catchError(() => of(null)))
      : of(null);
  }

  private taskUids(
    projectId: number,
    kind: 'STORY' | 'TASK',
    storyId: number,
    links: DevLink[],
  ): Observable<ReadonlyMap<number, number>> {
    if (kind !== 'STORY' || !links.some((link) => link.taskId !== null)) {
      return of(new Map());
    }
    return this.tasks.listByStory(projectId, storyId).pipe(
      map((tasks) => new Map(tasks.map((task) => [task.id, task.uid]))),
      catchError(() => of(new Map<number, number>())),
    );
  }
}
