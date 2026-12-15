// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';

export const REGISTER_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./register/register').then((m) => m.Register) },
];
