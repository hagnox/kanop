// SPDX-License-Identifier: AGPL-3.0-only
import { computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { Project } from '../../model/project';
import { isGone } from '../api-error';
import { Events } from '../events/events';
import { onProjectEvents } from '../events/live-events';
import { RESET_EVENT } from '../events/wire';
import { ProjectApi } from './project-api';
import { ProjectContext } from './project-context';

function sameRoles(a: Project, b: Project): boolean {
  return a.owned === b.owned && [...a.myRoles].sort().join() === [...b.myRoles].sort().join();
}

/**
 * Keeps the open project in step with the server: a change of the project (name,
 * key, privacy, archive) or of the user's own roles replaces it in the context, so the header,
 * the title and every right follow; a deleted project, or one the user can no longer read, sends
 * them back to the projects list with a notice, as legacy did. Call it in an injection context
 * that lives as long as the project is shown (the project layout).
 */
export function followProject(): void {
  const context = inject(ProjectContext);
  const api = inject(ProjectApi);
  const router = inject(Router);
  const notifications = inject(TuiNotificationService);
  const transloco = inject(TranslocoService);
  const projectId = computed(() => context.project()?.id ?? null);

  const shown = (id: number | null): Project | null => {
    const project = context.project();
    return project !== null && project.id === id ? project : null;
  };
  const notify = (key: string, project: Project, appearance: string): void => {
    notifications
      .open(transloco.translate(key, { project: project.pkey }), { appearance })
      .subscribe();
  };
  const leave = (key: string, project: Project): void => {
    notify(key, project, 'warning');
    context.clear();
    void router.navigate(['/projects']);
  };
  // An unchanged project (an echo of this tab's own change seen by another path, a team event
  // that changes nothing here) keeps its object: the screens and their forms do not re-render.
  const replace = (project: Project, fresh: Project, roles: 'notify' | 'quiet'): void => {
    if (JSON.stringify(fresh) === JSON.stringify(project)) {
      return;
    }
    context.set(fresh);
    if (roles === 'notify' && !sameRoles(project, fresh)) {
      notify('live.rolesChanged', fresh, 'info');
    }
  };

  onProjectEvents(projectId, 'project', (event, id) => {
    const project = shown(id);
    if (!project) {
      return;
    }
    if (event.type === RESET_EVENT) {
      api.get(id).subscribe({
        next: (fresh) => {
          if (shown(id)) {
            replace(project, fresh, 'notify');
          }
        },
        error: (error: unknown) => {
          if (isGone(error) && shown(id)) {
            leave('live.accessLost', project);
          }
        },
      });
    } else if (event.change === 'deleted') {
      leave('live.projectDeleted', project);
    } else if (event.item) {
      // Rendered for this reader (`myRoles`, `owned`), like `GET /projects/{id}`.
      replace(project, event.item as Project, 'quiet');
    }
  });

  inject(Events)
    .onUser('membership.changed')
    .pipe(takeUntilDestroyed())
    .subscribe((event) => {
      const project = shown(event.projectId);
      if (!project) {
        return;
      }
      if (event.item === null) {
        leave('live.accessLost', project);
      } else {
        replace(project, event.item as Project, 'notify');
      }
    });
}
