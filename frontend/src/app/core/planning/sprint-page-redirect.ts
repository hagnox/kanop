// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { RedirectFunction, Router } from '@angular/router';
import { navigationPaths } from '../project/project-navigation';

/**
 * `/projects/KAN/sprints/S7` is the address of a sprint: it opens the task board on it. Absolute,
 * because a relative redirect keeps the query of the address it replaces.
 */
export const sprintPageRedirect: RedirectFunction = ({ params }) => {
  const router = inject(Router);
  const paths = navigationPaths(router);
  const project = paths[paths.indexOf('projects') + 1];
  const sprint = String(params['sprint'] ?? '');
  return router.createUrlTree(['/projects', project, 'board'], {
    queryParams: /^[A-Za-z0-9]{1,18}$/.test(sprint) ? { sprint } : {},
  });
};
