// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth-guard';
import { LEGACY_REDIRECTS } from './core/routing/legacy-redirects';
import { settingsLabel } from './core/settings/settings-sections';
import type { SettingsFrame } from './shared/settings-layout/settings-layout';

const settingsLayout = () =>
  import('./shared/settings-layout/settings-layout').then((m) => m.SettingsLayout);

export const routes: Routes = [
  {
    path: 'login',
    title: 'titles.login',
    loadChildren: () => import('./pages/login/login.routes').then((m) => m.LOGIN_ROUTES),
  },
  {
    path: 'register',
    title: 'titles.register',
    loadChildren: () => import('./pages/register/register.routes').then((m) => m.REGISTER_ROUTES),
  },
  {
    path: 'forgot-password',
    title: 'titles.forgotPassword',
    loadComponent: () =>
      import('./pages/forgot-password/forgot-password/forgot-password').then(
        (m) => m.ForgotPassword,
      ),
  },
  {
    path: 'verify-email',
    title: 'titles.verifyEmail',
    loadComponent: () =>
      import('./pages/verify-email/verify-email/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'confirm-email',
    title: 'titles.confirmEmail',
    loadComponent: () =>
      import('./pages/confirm-email/confirm-email/confirm-email').then((m) => m.ConfirmEmail),
  },
  {
    path: 'reset-password',
    title: 'titles.resetPassword',
    loadComponent: () =>
      import('./pages/reset-password/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'consent',
    title: 'titles.consent',
    loadComponent: () => import('./pages/consent/consent/consent').then((m) => m.Consent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/layout/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: 'projects',
        title: 'titles.projects',
        loadChildren: () =>
          import('./pages/projects/projects.routes').then((m) => m.PROJECTS_ROUTES),
      },
      {
        path: 'spaces',
        title: 'spaces.title',
        loadChildren: () => import('./pages/spaces/spaces.routes').then((m) => m.SPACES_ROUTES),
      },
      {
        path: 'portfolios',
        title: 'portfolios.title',
        loadChildren: () =>
          import('./pages/portfolios/portfolios.routes').then((m) => m.PORTFOLIOS_ROUTES),
      },
      {
        path: 'my-tasks',
        title: 'myTasks.title',
        loadComponent: () => import('./pages/my-tasks/my-tasks').then((m) => m.MyTasks),
      },
      ...LEGACY_REDIRECTS,
      {
        path: 'profile',
        data: { settingsFrame: { testId: 'kn-profile-page' } satisfies SettingsFrame },
        loadComponent: settingsLayout,
        loadChildren: () => import('./pages/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
      {
        path: 'settings',
        loadChildren: () =>
          import('./pages/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      {
        path: 'teams',
        title: settingsLabel('teams'),
        data: { settingsFrame: { testId: 'kn-teams-frame' } satisfies SettingsFrame },
        loadComponent: settingsLayout,
        loadChildren: () => import('./pages/teams/teams.routes').then((m) => m.TEAMS_ROUTES),
      },
      { path: '', pathMatch: 'full', redirectTo: 'projects' },
      {
        path: '**',
        title: 'titles.notFound',
        loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
