// SPDX-License-Identifier: AGPL-3.0-only
import { computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, map, switchMap } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { DragSession } from '../drag/drag-session';
import { Events } from './events';

/**
 * Hands `handle` the events of the project `projectId()` (only those of `entity` when given, plus
 * every `reset`) for the life of the caller; a change of project switches the stream. Events that
 * come during a drag wait for its end: the CDK must not see its lists change under the pointer.
 * Call it in an injection context.
 */
export function onProjectEvents(
  projectId: () => number | null,
  entity: string | undefined,
  handle: (event: KanopEvent, projectId: number) => void,
): void {
  const events = inject(Events);
  onLiveEvents(projectId, (id) => events.on(id, entity), handle);
}

/** {@link onProjectEvents} for the events of a documentation space. */
export function onSpaceEvents(
  spaceId: () => number | null,
  entity: string | undefined,
  handle: (event: KanopEvent, spaceId: number) => void,
): void {
  const events = inject(Events);
  onLiveEvents(spaceId, (id) => events.onSpace(id, entity), handle);
}

function onLiveEvents(
  ownerId: () => number | null,
  stream: (id: number) => Observable<KanopEvent>,
  handle: (event: KanopEvent, id: number) => void,
): void {
  const drag = inject(DragSession);
  const owner = computed(ownerId);
  const held: { event: KanopEvent; id: number }[] = [];

  toObservable(owner)
    .pipe(
      switchMap((id) => (id === null ? EMPTY : stream(id).pipe(map((event) => ({ event, id }))))),
      takeUntilDestroyed(),
    )
    .subscribe((received) => {
      // Until the effect hands over the events held by the drag that just ended, the new ones
      // wait behind them, in order.
      if (drag.active() || held.length > 0) {
        held.push(received);
      } else {
        handle(received.event, received.id);
      }
    });

  effect(() => {
    if (drag.active()) {
      return;
    }
    untracked(() => {
      for (const { event, id } of held.splice(0)) {
        if (id === owner()) {
          handle(event, id);
        }
      }
    });
  });
}
