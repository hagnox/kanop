// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/routing/unsaved-changes-guard';
import { settingsGuard } from '../../core/settings/settings-guard';
import { settingsLabel } from '../../core/settings/settings-sections';
import { SettingsFrame } from '../../shared/settings-layout/settings-layout';

const frame: SettingsFrame = { testId: 'kn-settings-page' };

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    data: { settingsFrame: frame },
    loadComponent: () =>
      import('../../shared/settings-layout/settings-layout').then((m) => m.SettingsLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'display' },
      {
        path: 'display',
        title: settingsLabel('display'),
        loadComponent: () =>
          import('../profile/profile-preferences/profile-preferences').then(
            (m) => m.ProfilePreferences,
          ),
      },
      {
        path: 'notifications',
        title: settingsLabel('notifications'),
        loadComponent: () =>
          import('../account/notification-settings/notification-settings').then(
            (m) => m.NotificationSettings,
          ),
      },
      {
        path: 'security',
        title: settingsLabel('security'),
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./security-settings/security-settings').then((m) => m.SecuritySettings),
      },
      {
        path: 'tokens',
        title: settingsLabel('tokens'),
        loadComponent: () =>
          import('../account/access-tokens/access-tokens').then((m) => m.AccessTokens),
      },
      {
        path: 'forges',
        title: settingsLabel('forges'),
        loadComponent: () =>
          import('../account/forge-accounts/forge-accounts').then((m) => m.ForgeAccounts),
      },
      {
        path: 'projects',
        title: settingsLabel('projects'),
        // No guard: the page loads the projects itself, so its loading and error states show
        // instead of a stalled or silently refused navigation; a user managing none sees the empty state.
        loadComponent: () =>
          import('./managed-projects/managed-projects').then((m) => m.ManagedProjects),
      },
      {
        path: 'admin',
        data: { settings: 'users' },
        canActivate: [settingsGuard],
        loadChildren: () => import('../admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
      { path: '**', redirectTo: 'display' },
    ],
  },
];
