// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, TuiDataList, TuiDropdown, TuiHint, TuiIcon, TuiLoader } from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';
import { Project, ProjectSummary } from '../../../model/project';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { PopupLabel } from '../../../shared/popup-label/popup-label';
import { ProjectApi } from '../../project/project-api';
import { switchProjectUrl } from '../../project/project-switch';

/**
 * Set when a choice opens another project: the project header is rebuilt there, and the new
 * switcher takes the focus back so a keyboard user stays on it.
 */
let refocusAfterSwitch = false;

/**
 * "Projects" menu of the top bar: the user's projects, the open one checked. From a project, choosing
 * another opens the same window in it (`switchProjectUrl`); elsewhere it opens its first window.
 */
@Component({
  imports: [
    AppTheme,
    PopupLabel,
    RouterLink,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiLoader,
  ],
  selector: 'kn-project-switcher',
  styleUrl: './project-switcher.scss',
  templateUrl: './project-switcher.html',
})
export class ProjectSwitcher {
  private readonly api = inject(ProjectApi);
  private readonly router = inject(Router);

  /** The open project, null outside a project. */
  readonly project = input<Project | null>(null);
  /** Window shown in the open project (`backlog`, `board`...), empty while none is. */
  readonly page = input('');

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly projects = signal<ProjectSummary[] | null>(null);
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');

  /** The user's projects; the open one is listed first when it is not one of them (a visitor). */
  protected readonly currentId = computed(() => this.project()?.id ?? null);
  protected readonly rows = computed<ProjectSummary[] | null>(() => {
    const projects = this.projects();
    const current = this.project();
    if (!projects || !current || projects.some((project) => project.id === current.id)) {
      return projects;
    }
    return [current, ...projects];
  });

  constructor() {
    afterNextRender(() => {
      if (refocusAfterSwitch) {
        refocusAfterSwitch = false;
        this.focusTrigger();
      }
    });
  }

  protected toggle(open: boolean): void {
    this.open.set(open);
    if (open) {
      this.load();
    }
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list('mine').subscribe({
      next: (projects) => {
        this.projects.set(projects);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected choose(project: ProjectSummary): void {
    this.close();
    if (project.id === this.currentId()) {
      return;
    }
    refocusAfterSwitch = true;
    const url = this.project()
      ? switchProjectUrl(this.router.url, project)
      : `/projects/${project.pkey}`;
    void this.router.navigateByUrl(url).then((navigated) => {
      if (!navigated) {
        refocusAfterSwitch = false;
      }
    });
  }

  protected close(): void {
    this.open.set(false);
    this.focusTrigger();
  }

  private focusTrigger(): void {
    this.trigger().nativeElement.focus({ preventScroll: true });
  }
}
