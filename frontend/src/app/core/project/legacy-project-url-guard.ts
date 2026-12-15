// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { CanMatchFn, Params, RedirectCommand, Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { Auth } from '../auth/auth';
import { SprintApi } from '../planning/sprint-api';
import { ProjectContext } from './project-context';
import { navigationPaths, redirectInPlace } from './project-navigation';
import { projectRefOf } from './project-ref';

const NUMERIC = /^\d+$/;

/**
 * Opens a link written with ids (`/projects/12/board?sprint=33`, `/projects/12/retrospective/33`)
 * at its readable URL (`/projects/KAN/board?sprint=S7`) in a single redirect. A project that
 * cannot be loaded matches as is: the layout shows the error.
 * Matching runs before the auth guard of the project pages: a visitor who is not signed in matches
 * as is, so that guard sends them to the login with the address they asked for.
 */
export const legacyProjectUrlGuard: CanMatchFn = () => {
  const router = inject(Router);
  const url = router.currentNavigation()?.extractedUrl;
  const paths = navigationPaths(router);
  const at = paths.indexOf('projects') + 1;
  const ref = at > 0 ? projectRefOf(paths[at]) : null;
  if (typeof ref !== 'number' || !url) {
    return true;
  }
  const sprints = inject(SprintApi);
  const projects = inject(ProjectContext);
  return inject(Auth)
    .ensureLoaded()
    .pipe(
      switchMap((user) => (user ? projects.ensureLoaded(ref) : of(null))),
      switchMap((project) => {
        if (!project) {
          return of(true);
        }
        const rest = paths.slice(at + 1);
        const query: Params = { ...url.queryParams };
        const retrospective = rest[0] === 'retrospective' && NUMERIC.test(rest[1] ?? '');
        const sprintId = retrospective ? rest[1] : query['sprint'];
        const redirect = (sprintRef: string | null): RedirectCommand => {
          if (sprintRef !== null) {
            if (retrospective) {
              rest[1] = sprintRef;
            } else {
              query['sprint'] = sprintRef;
            }
          }
          const tree = router.createUrlTree(['/projects', project.pkey, ...rest], {
            queryParams: query,
            fragment: url.fragment ?? undefined,
          });
          return redirectInPlace(router, tree);
        };
        if (typeof sprintId !== 'string' || !NUMERIC.test(sprintId)) {
          return of(redirect(null));
        }
        return sprintRefOf(sprints, project.id, sprintId).pipe(map(redirect));
      }),
    );
};

/** An unknown sprint keeps its id: the page then says it is not found. */
function sprintRefOf(api: SprintApi, projectId: number, id: string): Observable<string | null> {
  return api.get(projectId, Number(id)).pipe(
    map((sprint) => sprint.ref),
    catchError(() => of(null)),
  );
}
