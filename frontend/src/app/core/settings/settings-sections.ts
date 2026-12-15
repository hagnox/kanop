// SPDX-License-Identifier: AGPL-3.0-only
import { PageCrumb } from '../../shared/page-header/page-header';

/** Who a group of settings applies to; also the order of the groups in the sidebar. */
export type SettingsScope = 'personal' | 'teams' | 'projects' | 'instance';

export const SETTINGS_SCOPES: readonly SettingsScope[] = [
  'personal',
  'teams',
  'projects',
  'instance',
];

/**
 * What a user needs to see an entry. Only hides entries and keeps the address from opening the
 * page: the backend still decides, and a refused call shows the page's error state.
 */
export type SettingsRight = 'user' | 'projectManager' | 'admin' | 'scripting';

export interface SettingsSection {
  /** Also the `kn-settings-nav-<id>` (instance: `kn-admin-nav-<id>`) test id of its entry. */
  id: string;
  scope: SettingsScope;
  /** Absolute url of the page. */
  url: string;
  icon: string;
  right: SettingsRight;
}

const ADMIN = '/settings/admin';

// Scripts comes last: it appears once the instance answers, so the other entries never move.
export const SETTINGS_SECTIONS = [
  {
    id: 'display',
    scope: 'personal',
    url: '/settings/display',
    icon: '@tui.sliders-horizontal',
    right: 'user',
  },
  {
    id: 'notifications',
    scope: 'personal',
    url: '/settings/notifications',
    icon: '@tui.mail',
    right: 'user',
  },
  {
    id: 'security',
    scope: 'personal',
    url: '/settings/security',
    icon: '@tui.shield',
    right: 'user',
  },
  {
    id: 'tokens',
    scope: 'personal',
    url: '/settings/tokens',
    icon: '@tui.key-round',
    right: 'user',
  },
  {
    id: 'forges',
    scope: 'personal',
    url: '/settings/forges',
    icon: '@tui.git-pull-request',
    right: 'user',
  },
  { id: 'teams', scope: 'teams', url: '/teams', icon: '@tui.users', right: 'user' },
  {
    id: 'projects',
    scope: 'projects',
    url: '/settings/projects',
    icon: '@tui.folder-kanban',
    right: 'projectManager',
  },
  {
    id: 'access',
    scope: 'instance',
    url: `${ADMIN}/access`,
    icon: '@tui.plug',
    right: 'admin',
  },
  { id: 'users', scope: 'instance', url: `${ADMIN}/users`, icon: '@tui.user-cog', right: 'admin' },
  {
    id: 'branding',
    scope: 'instance',
    url: `${ADMIN}/branding`,
    icon: '@tui.palette',
    right: 'admin',
  },
  {
    id: 'tags',
    scope: 'instance',
    url: `${ADMIN}/tags`,
    icon: '@tui.tag',
    right: 'admin',
  },
  {
    id: 'audit',
    scope: 'instance',
    url: `${ADMIN}/audit`,
    icon: '@tui.scroll-text',
    right: 'admin',
  },
  {
    id: 'provisioning',
    scope: 'instance',
    url: `${ADMIN}/provisioning`,
    icon: '@tui.user-plus',
    right: 'admin',
  },
  {
    id: 'assistant',
    scope: 'instance',
    url: `${ADMIN}/assistant`,
    icon: '@tui.sparkles',
    right: 'admin',
  },
  {
    id: 'scripting',
    scope: 'instance',
    url: `${ADMIN}/scripting`,
    icon: '@tui.file-code',
    right: 'scripting',
  },
] as const satisfies readonly SettingsSection[];

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

export function settingsSection(id: SettingsSectionId): SettingsSection {
  return SETTINGS_SECTIONS.find((section) => section.id === id)!;
}

export function settingsUrl(id: SettingsSectionId): string {
  return settingsSection(id).url;
}

/** Transloco key naming the page: its sidebar entry, its title and its tab title. */
export function settingsLabel(id: string): string {
  return `settings.sections.${id}`;
}

/** Whether a url belongs to the area served by the settings sidebar (settings and teams). */
export function isSettingsUrl(url: string): boolean {
  return /^\/(?:settings|teams)(?:[/?#]|$)/.test(url);
}

/** Section a url belongs to (`/teams/4` -> `teams`, `/settings/admin/users?q=a` -> `users`), else null. */
export function settingsEntryOf(url: string): string | null {
  const path = url.split(/[?#]/)[0];
  return (
    SETTINGS_SECTIONS.find((section) => path === section.url || path.startsWith(section.url + '/'))
      ?.id ?? null
  );
}

/** Breadcrumb over a settings page: Settings > its group (the group's first page). */
export function settingsCrumbs(id: SettingsSectionId): PageCrumb[] {
  const scope = settingsSection(id).scope;
  const first = SETTINGS_SECTIONS.find((section) => section.scope === scope)!;
  return [
    { key: 'settings.title', link: '/settings', testId: 'kn-page-crumb-settings' },
    { key: `settings.groups.${scope}`, link: first.url, testId: `kn-page-crumb-settings-${scope}` },
  ];
}
