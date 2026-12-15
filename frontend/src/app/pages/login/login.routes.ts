// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';

export const LOGIN_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./login/login').then((m) => m.Login) },
];
