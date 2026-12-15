// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Auth } from '../auth/auth';
import { signedOut } from '../auth/unauthorized-interceptor';
import { ProjectContext } from '../project/project-context';
import { Events } from './events';

/**
 * Ties the event stream to the session: started once a user is signed in, stopped at sign-out
 * (which closes it in every tab), watching the shown project when the user is not in it. Created
 * at startup by an app initializer.
 */
@Service()
export class EventsSession {
  constructor() {
    const auth = inject(Auth);
    const events = inject(Events);
    const context = inject(ProjectContext);
    const router = inject(Router);

    const userId = computed(() => auth.me()?.id ?? null);
    effect(() => {
      const id = userId();
      untracked(() => {
        events.stop();
        if (id !== null) {
          events.start(id);
        }
      });
    });

    const watched = computed(() => {
      const project = context.project();
      return project && !project.privateProject && !context.member() ? project.id : null;
    });
    effect(() => {
      const projectId = watched();
      untracked(() => events.watch(projectId));
    });

    events.signedOut.pipe(takeUntilDestroyed()).subscribe(() => signedOut(auth, router));
  }
}
