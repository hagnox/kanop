// SPDX-License-Identifier: AGPL-3.0-only
import { Routes } from '@angular/router';

export const PORTFOLIOS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./portfolio-list/portfolio-list').then((m) => m.PortfolioList),
  },
  {
    path: ':portfolioId',
    loadComponent: () => import('./portfolio-page/portfolio-page').then((m) => m.PortfolioPage),
  },
];
