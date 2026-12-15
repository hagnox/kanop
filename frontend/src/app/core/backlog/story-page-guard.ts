// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { Auth } from '../auth/auth';
import { ProjectContext } from '../project/project-context';
import { navigationPaths, redirectInPlace } from '../project/project-navigation';
import { projectRefOf } from '../project/project-ref';
import { backlogLink } from './backlog-link';
import { StoryApi } from './story-api';

/**
 * `/projects/KAN/stories/12` is the shareable address of story KAN-12: it opens the backlog with
 * the story's details, in one redirect. A story that cannot be read leaves the backlog alone. A
 * visitor who is not signed in matches, so the auth guard of the project pages sends them to the
 * login with this address.
 */
export const storyPageGuard: CanMatchFn = (_route, segments) => {
  const router = inject(Router);
  const stories = inject(StoryApi);
  const paths = navigationPaths(router);
  const ref = projectRefOf(paths[paths.indexOf('projects') + 1]);
  const uid = segments[1]?.path ?? '';
  if (ref === null || !/^[1-9]\d{0,8}$/.test(uid)) {
    return false;
  }
  const projects = inject(ProjectContext);
  return inject(Auth)
    .ensureLoaded()
    .pipe(
      switchMap((user) => (user ? projects.ensureLoaded(ref) : of(true as const))),
      switchMap((project) => {
        if (project === true) {
          return of(true);
        }
        if (!project) {
          return of(false);
        }
        const backlog = (story?: number) => {
          const link = backlogLink(project.pkey, { story });
          return redirectInPlace(
            router,
            router.createUrlTree(link.commands, { queryParams: link.queryParams }),
          );
        };
        return stories.get(project.id, `${project.pkey}-${uid}`).pipe(
          map((story) => backlog(story.id)),
          catchError(() => of(backlog())),
        );
      }),
    );
};
