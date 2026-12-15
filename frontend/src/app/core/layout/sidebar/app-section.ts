// SPDX-License-Identifier: AGPL-3.0-only
import { SidebarSection } from './sidebar';

/**
 * The top bar's own destinations (projects, teams, spaces, portfolios). On a phone the bar has no room for
 * them, so the navigation drawer lists them after the area's sections.
 */
export const APP_SECTION: SidebarSection = {
  id: 'app',
  label: 'shell.navigation.section',
  entries: [
    {
      id: 'app-projects',
      label: 'project.switcher.label',
      icon: '@tui.folder-kanban',
      link: ['/projects'],
      testId: 'kn-app-nav-projects',
    },
    {
      id: 'app-teams',
      label: 'shell.teams.label',
      icon: '@tui.users',
      link: ['/teams'],
      testId: 'kn-app-nav-teams',
    },
    {
      id: 'app-spaces',
      label: 'spaces.nav.label',
      icon: '@tui.library',
      link: ['/spaces'],
      testId: 'kn-app-nav-spaces',
    },
    {
      id: 'app-portfolios',
      label: 'portfolios.nav.label',
      icon: '@tui.briefcase',
      link: ['/portfolios'],
      testId: 'kn-app-nav-portfolios',
    },
  ],
};

/** Entry of APP_SECTION that the URL shows, if any. */
export function appEntryOf(url: string): string | null {
  const match = /^\/(projects|teams|spaces|portfolios)(\/|\?|#|$)/.exec(url);
  return match ? `app-${match[1]}` : null;
}
