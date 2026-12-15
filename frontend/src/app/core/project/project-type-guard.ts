// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { map, switchMap, take } from 'rxjs';
import { ProjectType, projectTypeOf } from '../../model/project';
import { backlogLink } from '../backlog/backlog-link';
import { ProjectContext } from './project-context';
import { navigationPaths } from './project-navigation';
import { ProjectRef, projectRefOf } from './project-ref';

/** Project in the URL being matched: the segment right before the guarded one (`/projects/KAN/planning`). */
function projectRefInUrl(router: Router, guarded: string): ProjectRef | null {
  const paths = navigationPaths(router);
  return projectRefOf(paths[paths.lastIndexOf(guarded) - 1]);
}

/**
 * Lets the route match only for a project of the given type, else sends the user to the backlog.
 * Runs before the project layout exists, so it loads the project itself (shared with the layout);
 * when the project cannot be loaded the route matches and the layout shows the error.
 */
export const projectTypeGuard =
  (type: ProjectType): CanMatchFn =>
  (_route, segments) => {
    const router = inject(Router);
    const page = segments[0]?.path ?? '';
    const ref = projectRefInUrl(router, page);
    if (ref === null) {
      return true;
    }
    const notify = redirectNotice();
    return inject(ProjectContext)
      .ensureLoaded(ref)
      .pipe(
        map((project) => {
          if (!project || projectTypeOf(project) === type) {
            return true;
          }
          notify(page);
          return router.createUrlTree(backlogLink(project.pkey).commands);
        }),
      );
  };

/**
 * A short notice saying why the page asked for is not shown (it would look like a broken link),
 * one text per page: naming the page and the project type it belongs to read in circles for Kanban.
 */
function redirectNotice(): (page: string) => void {
  const notifications = inject(TuiNotificationService);
  const transloco = inject(TranslocoService);
  // A pasted link runs the guard before the translations are loaded.
  return (page) =>
    transloco
      .selectTranslation()
      .pipe(
        take(1),
        switchMap(() =>
          notifications.open(transloco.translate(`project.typeRedirect.${page}`), {
            appearance: 'info',
          }),
        ),
      )
      .subscribe();
}
