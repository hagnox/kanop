// SPDX-License-Identifier: AGPL-3.0-only
import { PROJECT_TYPES, ProjectType } from '../../model/project';

export interface ProjectTab {
  id: string;
  icon: string;
  /** Legacy window colour of the icon (a `--kn-nav-*` token of styles.scss). */
  color: string;
  /** Project types that have this window: planning and the task board are Scrum, Kanban is Kanban. */
  types: readonly ProjectType[];
  /** Group of the project sidebar the window is listed in. */
  section: ProjectSection;
}

export type ProjectSection = 'planning' | 'development' | 'project';

const BOTH: readonly ProjectType[] = PROJECT_TYPES;

/** Project windows in legacy menu order, with their icon; the id is the route path. */
export const PROJECT_TABS: readonly ProjectTab[] = [
  {
    id: 'backlog',
    icon: '@tui.layers',
    color: 'var(--kn-nav-backlog)',
    types: BOTH,
    section: 'planning',
  },
  {
    id: 'planning',
    icon: '@tui.calendar-range',
    color: 'var(--kn-nav-planning)',
    types: ['SCRUM'],
    section: 'planning',
  },
  {
    id: 'board',
    icon: '@tui.square-kanban',
    color: 'var(--kn-nav-board)',
    types: ['SCRUM'],
    section: 'planning',
  },
  {
    id: 'features',
    icon: '@tui.puzzle',
    color: 'var(--kn-nav-features)',
    types: BOTH,
    section: 'planning',
  },
  {
    id: 'kanban',
    icon: '@tui.columns-3',
    color: 'var(--kn-nav-kanban)',
    types: ['KANBAN'],
    section: 'planning',
  },
  {
    id: 'reports',
    icon: '@tui.chart-column',
    color: 'var(--kn-nav-reports)',
    types: BOTH,
    section: 'planning',
  },
  {
    id: 'docs',
    icon: '@tui.book-open',
    color: 'var(--kn-nav-docs)',
    types: BOTH,
    section: 'development',
  },
  {
    id: 'members',
    icon: '@tui.users',
    color: 'var(--kn-nav-members)',
    types: BOTH,
    section: 'project',
  },
  {
    id: 'settings',
    icon: '@tui.settings',
    color: 'var(--kn-nav-settings)',
    types: BOTH,
    section: 'project',
  },
];

export function tabsOf(type: ProjectType): ProjectTab[] {
  return PROJECT_TABS.filter((tab) => tab.types.includes(type));
}

/** Settings pages listed under the sidebar's Settings entry (apps and repositories have entries of their own). */
export const SETTINGS_PAGES = [
  { id: 'general', icon: '@tui.sliders-horizontal' },
  { id: 'preferences', icon: '@tui.settings-2' },
  { id: 'team', icon: '@tui.contact-round' },
  { id: 'columns', icon: '@tui.columns-3' },
  { id: 'templates', icon: '@tui.file-text' },
  { id: 'notes-templates', icon: '@tui.notebook-text' },
  { id: 'tags', icon: '@tui.tag' },
  { id: 'actors', icon: '@tui.user-round' },
] as const;

/** A page of the project settings, also its route path under `settings/`. */
export type ProjectSettingsPage = (typeof SETTINGS_PAGES)[number]['id'] | 'apps' | 'repositories';

/** Transloco key of a project settings page's name: its sidebar entry and its page title. */
export function settingsPageLabel(page: ProjectSettingsPage, type: ProjectType): string {
  switch (page) {
    case 'columns':
      return `project.sidebar.entries.columns.${type}`;
    case 'repositories':
      return 'project.sidebar.entries.code';
    default:
      return `project.sidebar.entries.${page}`;
  }
}

/**
 * Transloco key of the sentence under a settings page's title (the page header's subtitle); the
 * General page has none. A new page must say what it holds here.
 */
export const SETTINGS_PAGE_HINTS: Readonly<Record<ProjectSettingsPage, string | null>> = {
  general: null,
  preferences: null,
  team: 'project.team.hint',
  columns: 'settings.columns.hint',
  templates: 'settings.templates.hint',
  'notes-templates': 'notes.templates.hint',
  tags: 'tags.catalog.projectHint',
  actors: 'actors.hint',
  apps: 'apps.hint',
  repositories: 'scm.hint',
};
