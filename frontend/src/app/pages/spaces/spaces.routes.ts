// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';
import { docsRoutes } from '../projects/project-docs/docs.routes';

export const SPACES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./space-list/space-list').then((m) => m.SpaceList),
  },
  {
    path: ':spaceKey',
    loadComponent: () => import('./space-docs/space-docs').then((m) => m.SpaceDocs),
    children: docsRoutes(),
  },
];
