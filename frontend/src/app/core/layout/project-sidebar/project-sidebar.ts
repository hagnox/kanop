// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { catchError, filter, map, of, switchMap } from 'rxjs';
import { Sprint } from '../../../model/planning';
import { ProjectType } from '../../../model/project';
import { RETROSPECTIVE_APP } from '../../../model/retrospective';
import { SprintApi } from '../../planning/sprint-api';
import { ProjectContext } from '../../project/project-context';
import {
  ProjectSection,
  SETTINGS_PAGES,
  settingsPageLabel,
  tabsOf,
} from '../../project/project-tabs';
import { Sidebar, SidebarEntry, SidebarSection } from '../sidebar/sidebar';

/** Planning windows in the order of the sidebar (releases first, as the plan comes first). */
const PLANNING_ORDER = ['planning', 'backlog', 'features', 'board', 'kanban', 'reports'];

/** Settings sections reached from their own entry rather than from Settings. */
const SETTINGS_ENTRIES: Readonly<Record<string, string>> = { repositories: 'code', apps: 'apps' };

const SETTINGS_PAGE_IDS: readonly string[] = SETTINGS_PAGES.map((page) => page.id);

/**
 * Entry of the project sidebar a url belongs to (`/projects/KAN/settings/apps` -> `apps`,
 * `/projects/KAN/settings/team` -> `team`), else null. Router-link activity cannot tell Settings from
 * its pages, nor the settings pages that have an entry of their own, so the sidebar marks its
 * current entry from this. Unknown settings pages redirect to General.
 */
export function sidebarEntryOf(url: string): string | null {
  const match = /^\/projects\/[^/?#]+\/([^/?#]+)(?:\/([^/?#]+))?/.exec(url);
  if (!match) {
    return null;
  }
  const [, page, sub = ''] = match;
  if (page !== 'settings') {
    return page;
  }
  return SETTINGS_ENTRIES[sub] ?? (SETTINGS_PAGE_IDS.includes(sub) ? sub : 'general');
}

/** Sprint whose retrospective the sidebar opens: the running one, else the last finished one. */
export function retrospectiveSprint(sprints: readonly Sprint[]): Sprint | null {
  const running = sprints.find((sprint) => sprint.state === 'IN_PROGRESS');
  if (running) {
    return running;
  }
  const done = sprints.filter((sprint) => sprint.state === 'DONE');
  return done.reduce<Sprint | null>(
    (last, sprint) => (!last || sprint.endDate > last.endDate ? sprint : last),
    null,
  );
}

/**
 * Sidebar of an open project: the project, its planning and development windows, then members and
 * settings, whose pages are listed under it while one of them is shown.
 */
@Component({
  imports: [Sidebar, TranslocoPipe, TuiBadge, TuiHint],
  selector: 'kn-project-sidebar',
  styleUrl: './project-sidebar.scss',
  templateUrl: './project-sidebar.html',
})
export class ProjectSidebar {
  private readonly router = inject(Router);
  private readonly sprints = inject(SprintApi);
  protected readonly context = inject(ProjectContext);

  readonly expanded = input(true);
  /** Shown in the drawer of narrow windows: no fold button, a close button instead. */
  readonly drawer = input(false);
  /** The fold button (rail) or the close button (drawer). */
  readonly toggle = output<void>();

  protected readonly current = signal(sidebarEntryOf(this.router.url));

  // Read again on every page change: starting or closing a sprint (planning, board) changes
  // which sprint the entry opens.
  private readonly retrospective = toSignal(
    toObservable(
      computed(
        () => {
          this.current();
          const project = this.context.project();
          const shown =
            !!project &&
            this.context.isScrum() &&
            this.context.member() &&
            this.context.isAppActive(RETROSPECTIVE_APP);
          return shown ? project.id : null;
        },
        { equal: () => false },
      ),
    ).pipe(
      switchMap((id) =>
        id === null
          ? of(null)
          : this.sprints.list(id).pipe(
              map(retrospectiveSprint),
              // A shortcut only: without the sprints the entry stays hidden, the planning page
              // still leads to the retrospective.
              catchError(() => of(null)),
            ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly sections = computed<SidebarSection[]>(() => {
    const project = this.context.project();
    if (!project) {
      return [];
    }
    const windows = (section: ProjectSection): SidebarEntry[] =>
      windowsOf(this.context.type(), section, project.pkey);
    const planning = windows('planning').sort(
      (a, b) => PLANNING_ORDER.indexOf(a.id) - PLANNING_ORDER.indexOf(b.id),
    );
    const sprint = this.retrospective();
    if (sprint) {
      planning.push({
        id: 'retrospective',
        label: 'project.sidebar.entries.retrospective',
        icon: '@tui.messages-square',
        link: ['/projects', project.pkey, 'retrospective', sprint.ref],
        testId: 'kn-project-retrospective-tab',
      });
    }
    const development = windows('development');
    if (this.context.canViewRepositories()) {
      development.unshift({
        id: 'code',
        label: settingsPageLabel('repositories', this.context.type()),
        icon: '@tui.git-branch',
        link: ['/projects', project.pkey, 'settings', 'repositories'],
        testId: 'kn-project-code-tab',
      });
    }
    development.push({
      id: 'apps',
      label: settingsPageLabel('apps', this.context.type()),
      icon: '@tui.blocks',
      link: ['/projects', project.pkey, 'settings', 'apps'],
      testId: 'kn-project-apps-tab',
    });
    return [
      { id: 'planning', label: 'project.sidebar.planning', entries: planning },
      { id: 'development', label: 'project.sidebar.development', entries: development },
    ];
  });

  protected readonly bottom = computed<SidebarEntry[]>(() => {
    const project = this.context.project();
    if (!project) {
      return [];
    }
    const current = this.current();
    const inSettings = SETTINGS_PAGE_IDS.includes(current ?? '');
    return windowsOf(this.context.type(), 'project', project.pkey).map((entry) =>
      entry.id === 'settings' && inSettings
        ? {
            ...entry,
            children: settingsPagesOf(
              this.context.type(),
              project.pkey,
              this.context.canManageTags(),
            ),
          }
        : entry,
    );
  });

  constructor() {
    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.current.set(sidebarEntryOf(this.router.url)));
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }
}

function windowsOf(type: ProjectType, section: ProjectSection, projectKey: string): SidebarEntry[] {
  return tabsOf(type)
    .filter((tab) => tab.section === section)
    .map((tab) => ({
      id: tab.id,
      label: `project.tabs.${tab.id}`,
      icon: tab.icon,
      link: ['/projects', projectKey, tab.id],
      testId: `kn-project-${tab.id}-tab`,
    }));
}

function settingsPagesOf(type: ProjectType, projectKey: string, tags: boolean): SidebarEntry[] {
  return SETTINGS_PAGES.filter(
    (page) => (tags || page.id !== 'tags') && (type === 'SCRUM' || page.id !== 'notes-templates'),
  ).map((page) => ({
    id: page.id,
    label: settingsPageLabel(page.id, type),
    icon: page.icon,
    link: ['/projects', projectKey, 'settings', page.id],
    testId: `kn-project-settings-${page.id}-tab`,
  }));
}
