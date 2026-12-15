// SPDX-License-Identifier: AGPL-3.0-only
import { Route } from '@angular/router';
import { unsavedChangesGuard } from '../../../core/routing/unsaved-changes-guard';

/** The docs home and the page routes, under a project's `docs` and under a space. */
export function docsRoutes(extra: readonly Route[] = []): Route[] {
  return [
    {
      path: '',
      loadComponent: () => import('./docs-home/docs-home').then((m) => m.DocsHome),
    },
    // Before `:pageId`, which would take any word.
    ...extra,
    {
      path: ':pageId',
      canDeactivate: [unsavedChangesGuard],
      loadComponent: () => import('./doc-page/doc-page').then((m) => m.DocPageView),
    },
    {
      path: ':pageId/history',
      loadComponent: () =>
        import('./doc-page/doc-page-history/doc-page-history').then((m) => m.DocPageHistory),
    },
  ];
}
