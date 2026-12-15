// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/routing/unsaved-changes-guard';

export const TEAMS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./teams-layout/teams-layout').then((m) => m.TeamsLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./team-create/team-create').then((m) => m.TeamCreate),
      },
      {
        path: ':teamId',
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./team-editor/team-editor').then((m) => m.TeamEditor),
      },
    ],
  },
];
