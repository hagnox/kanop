// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';
import { filter } from 'rxjs';
import { userName } from '../../../model/user';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { Auth } from '../../auth/auth';
import { SettingsAccess } from '../../settings/settings-access';
import {
  SETTINGS_SCOPES,
  SettingsSection,
  settingsEntryOf,
  settingsLabel,
} from '../../settings/settings-sections';
import { Sidebar, SidebarEntry, SidebarSection } from '../sidebar/sidebar';

/**
 * Sidebar of the settings and teams pages: the signed-in user, then one titled group per scope
 * (personal, teams, projects, instance) holding the sections the user may see.
 */
@Component({
  imports: [Sidebar, TranslocoPipe, TuiHint, UserAvatar],
  selector: 'kn-account-sidebar',
  styleUrl: './account-sidebar.scss',
  templateUrl: './account-sidebar.html',
})
export class AccountSidebar {
  private readonly router = inject(Router);
  protected readonly me = inject(Auth).me;

  readonly expanded = input(true);
  readonly drawer = input(false);
  readonly toggle = output<void>();

  protected readonly current = signal(settingsEntryOf(this.router.url));
  protected readonly displayName = computed(() => {
    const user = this.me();
    return user ? userName(user) : '';
  });

  private readonly visible = toSignal(inject(SettingsAccess).visibleSections(), {
    initialValue: [],
  });

  protected readonly sections = computed<SidebarSection[]>(() =>
    SETTINGS_SCOPES.map((scope) => ({
      id: scope,
      label: `settings.groups.${scope}`,
      entries: this.visible()
        .filter((section) => section.scope === scope)
        .map(entryOf),
    })).filter((group) => group.entries.length > 0),
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.current.set(settingsEntryOf(this.router.url)));
  }
}

function entryOf(section: SettingsSection): SidebarEntry {
  const prefix = section.scope === 'instance' ? 'kn-admin-nav-' : 'kn-settings-nav-';
  return {
    id: section.id,
    label: settingsLabel(section.id),
    icon: section.icon,
    link: [section.url],
    testId: prefix + section.id,
  };
}
