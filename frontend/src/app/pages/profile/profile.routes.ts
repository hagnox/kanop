// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/routing/unsaved-changes-guard';

/** Who I am: name, photo and e-mail. What I configure is under /settings. */
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'titles.profile',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./profile-info/profile-info').then((m) => m.ProfileInfo),
  },
  { path: '**', redirectTo: '' },
];
