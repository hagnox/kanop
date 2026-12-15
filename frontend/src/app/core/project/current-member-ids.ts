// SPDX-License-Identifier: AGPL-3.0-only
import { Signal, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';
import { ProjectApi } from './project-api';
import { ProjectContext } from './project-context';

/**
 * Ids of the people who are members of the page's project now, for filters that put them before
 * people who only left items behind (tasks kept from before a team change). Null until read, and
 * when the list cannot be read: callers then keep everyone together.
 */
export function currentMemberIds(): Signal<ReadonlySet<number> | null> {
  const api = inject(ProjectApi);
  const context = inject(ProjectContext);
  const projectId = computed(() => context.project()?.id ?? null);
  return toSignal(
    toObservable(projectId).pipe(
      switchMap((id) =>
        id === null
          ? of(null)
          : api.members(id).pipe(
              map((list): ReadonlySet<number> => new Set(list.map((member) => member.user.id))),
              catchError(() => of(null)),
            ),
      ),
    ),
    { initialValue: null },
  );
}
