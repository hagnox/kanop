// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDropdown, TuiHint, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import {
  TuiBadge,
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
  TuiTabs,
} from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import {
  Subject,
  catchError,
  combineLatest,
  filter,
  finalize,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { TaskApi } from '../../core/board/task-api';
import { taskLink } from '../../core/global-search/search-link';
import { LocalizedNumberPipe } from '../../core/i18n/localized-number-pipe';
import { LastProject } from '../../core/project/last-project';
import { ProjectApi } from '../../core/project/project-api';
import { ProjectSummary, ProjectType } from '../../model/project';
import { DailyTasks, MyProjectTasks, Task } from '../../model/task';
import { PageHeader } from '../../shared/page-header/page-header';
import { TaskStateBadge } from '../../shared/task-state/task-state';

/** Sections of the daily view, in the order of a daily meeting. */
const DAILY_SECTIONS = ['inProgress', 'blocked', 'done', 'todo'] as const;
type DailySection = (typeof DAILY_SECTIONS)[number];

const DAY_CHOICES = [1, 2, 3, 7] as const;

interface TaskProject {
  projectKey: string;
  projectType: ProjectType;
}

/**
 * "My tasks" (legacy home widget and daily view): the open tasks the user holds in every project,
 * and, for a Scrum project, their tasks of the running sprint sorted for a daily meeting.
 */
@Component({
  imports: [
    FormsModule,
    LocalizedNumberPipe,
    NgTemplateOutlet,
    PageHeader,
    RouterLink,
    TaskStateBadge,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHint,
    TuiLabel,
    TuiSelect,
    TuiSkeleton,
    TuiTabs,
    TuiTextfield,
  ],
  selector: 'kn-my-tasks',
  templateUrl: './my-tasks.html',
  styleUrl: './my-tasks.scss',
})
export class MyTasks {
  private readonly api = inject(TaskApi);
  private readonly projectApi = inject(ProjectApi);
  private readonly lastProject = inject(LastProject);
  private readonly transloco = inject(TranslocoService);

  protected readonly placeholders = [1, 2, 3];
  protected readonly sections = DAILY_SECTIONS;
  protected readonly dayChoices = [...DAY_CHOICES];
  protected readonly tab = signal(0);

  protected readonly groups = signal<MyProjectTasks[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  protected readonly scrumProjects = signal<ProjectSummary[]>([]);
  protected readonly project = signal<ProjectSummary | null>(null);
  protected readonly days = signal<number>(1);
  protected readonly daily = signal<DailyTasks | null>(null);
  protected readonly dailyLoading = signal(false);
  protected readonly dailyFailed = signal(false);
  private projectsLoaded = false;
  private readonly dailyRetries = new Subject<void>();
  private readonly dailyQuery = computed(() => {
    const project = this.project();
    return project ? { projectId: project.id, days: this.days() } : null;
  });

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly stringifyProject = (project: ProjectSummary): string =>
    `${project.pkey} · ${project.name}`;
  protected readonly stringifyDays = computed(() => {
    this.translation();
    return (count: number): string =>
      count === 1
        ? this.transloco.translate('myTasks.daily.dayValue')
        : this.transloco.translate('myTasks.daily.daysValue', { count });
  });

  constructor() {
    this.load();
    // switchMap drops the answer of a project or a number of days the user already left.
    combineLatest([toObservable(this.dailyQuery), this.dailyRetries.pipe(startWith(undefined))])
      .pipe(
        map(([query]) => query),
        filter((query) => query !== null),
        switchMap(({ projectId, days }) => {
          this.dailyLoading.set(true);
          this.dailyFailed.set(false);
          return this.api.daily(projectId, days).pipe(
            map((daily): DailyTasks | null => daily),
            catchError(() => {
              this.dailyFailed.set(true);
              return of(null);
            }),
            finalize(() => this.dailyLoading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((daily) => {
        if (daily) {
          this.daily.set(daily);
        }
      });
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .mine()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (groups) => this.groups.set(groups),
        error: () => this.failed.set(true),
      });
  }

  protected selectTab(index: number): void {
    this.tab.set(index);
    if (index === 1 && !this.projectsLoaded) {
      this.loadProjects();
    }
  }

  protected loadProjects(): void {
    this.dailyFailed.set(false);
    this.projectApi.list('mine').subscribe({
      next: (projects) => {
        this.projectsLoaded = true;
        const scrum = projects.filter((project) => project.type !== 'KANBAN' && !project.archived);
        this.scrumProjects.set(scrum);
        const last = this.lastProject.project()?.id;
        const first = this.groups().find((group) => scrum.some((p) => p.id === group.projectId));
        this.project.set(
          scrum.find((p) => p.id === last) ??
            scrum.find((p) => p.id === first?.projectId) ??
            scrum[0] ??
            null,
        );
      },
      error: () => this.dailyFailed.set(true),
    });
  }

  protected retryDaily(): void {
    if (this.project()) {
      this.dailyRetries.next();
    } else {
      this.loadProjects();
    }
  }

  protected link(project: TaskProject, task: Task) {
    return taskLink({
      id: task.id,
      projectKey: project.projectKey,
      projectType: project.projectType,
      storyId: task.storyId,
      storyState: null,
      sprintId: task.sprintId,
    });
  }

  protected dailyProject(): TaskProject | null {
    const project = this.project();
    return project ? { projectKey: project.pkey, projectType: 'SCRUM' } : null;
  }

  protected sectionTasks(daily: DailyTasks, section: DailySection): Task[] {
    return daily[section];
  }
}
