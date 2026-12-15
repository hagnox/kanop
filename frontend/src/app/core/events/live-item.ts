// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { Observable } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { isGone } from '../api-error';
import { ActorNames } from './actor-names';
import { onProjectEvents } from './live-events';
import { RESET_EVENT } from './wire';

/** Someone else changed the fields being edited; `actor` is their name, null when unknown. */
export interface RemoteChange {
  readonly actor: string | null;
}

export interface FollowItemOptions<T extends { id: number }> {
  /** Event entity of the item (`story`, `task`, `feature`). */
  readonly entity: string;
  readonly projectId: () => number;
  /** Id of the item the panel shows. */
  readonly id: () => number | null;
  /** The item as shown, null while it loads. */
  readonly current: () => T | null;
  /** The form holds edits not saved yet. */
  readonly dirty: () => boolean;
  /** The values the form edits: a change of these while the form is dirty is a conflict. */
  readonly edited: (item: T) => unknown;
  /** Shows the item and resets the form to it. */
  readonly apply: (item: T) => void;
  /** Shows the item (header, state, counters) and keeps the form as typed. */
  readonly show: (item: T) => void;
  /** Reads the item again after a `reset` of the stream (events were missed). */
  readonly read: (projectId: number, id: number) => Observable<T>;
  /** Name of the item in the deletion notice (`KAN-12`). */
  readonly label: (item: T) => string;
  /** The item is gone: the panel closes. */
  readonly removed: () => void;
}

export interface LiveItem {
  /** Set while the form keeps edits over a newer version of the fields; cleared by a save. */
  readonly conflict: Signal<RemoteChange | null>;
  /** Drops the edits: the form takes the latest version. */
  reload(): void;
  /** The form was reset to the item (loaded or saved): no conflict left. */
  settle(): void;
}

/**
 * Keeps the item of a details panel in step with the changes of others: a clean
 * form takes them at once; a dirty form is never overwritten, the panel shows the new version
 * around it and a "changed by" notice when the edited fields changed. An item deleted elsewhere
 * closes the panel with a notice, as legacy did. Call it in an injection context.
 */
export function followItem<T extends { id: number }>(options: FollowItemOptions<T>): LiveItem {
  const names = inject(ActorNames);
  const notifications = inject(TuiNotificationService);
  const transloco = inject(TranslocoService);
  const destroyRef = inject(DestroyRef);
  const conflict = signal<RemoteChange | null>(null);
  // A name read for an older change must not raise a notice cleared since.
  let generation = 0;

  const settle = (): void => {
    generation++;
    conflict.set(null);
  };

  const update = (projectId: number, item: T, actorId: number | null): void => {
    const current = options.current();
    if (!current || current.id !== item.id) {
      return;
    }
    if (!options.dirty()) {
      settle();
      options.apply(item);
      return;
    }
    const changed =
      JSON.stringify(options.edited(item)) !== JSON.stringify(options.edited(current));
    options.show(item);
    if (changed) {
      const token = ++generation;
      names.of(projectId, actorId).subscribe((actor) => {
        if (token === generation) {
          conflict.set({ actor });
        }
      });
    }
  };

  const remove = (projectId: number, item: T, actorId: number | null): void => {
    const label = options.label(item);
    settle();
    options.removed();
    names.of(projectId, actorId).subscribe((actor) =>
      notifications
        .open(
          transloco.translate(actor ? 'live.deletedBy' : 'live.deleted', {
            item: label,
            user: actor,
          }),
          { appearance: 'warning' },
        )
        .subscribe(),
    );
  };

  const reread = (projectId: number, item: T): void => {
    options
      .read(projectId, item.id)
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (fresh) => update(projectId, fresh, null),
        error: (error: unknown) => {
          if (isGone(error) && options.current()?.id === item.id) {
            remove(projectId, item, null);
          }
        },
      });
  };

  const receive = (projectId: number, event: KanopEvent): void => {
    const current = options.current();
    if (!current || current.id !== options.id()) {
      return;
    }
    if (event.type === RESET_EVENT) {
      reread(projectId, current);
      return;
    }
    if (event.id !== current.id) {
      return;
    }
    if (event.change === 'deleted' || event.item === null) {
      remove(projectId, current, event.actorId);
    } else {
      update(projectId, event.item as T, event.actorId);
    }
  };

  onProjectEvents(options.projectId, options.entity, (event, projectId) =>
    receive(projectId, event),
  );

  return {
    conflict: conflict.asReadonly(),
    reload: () => {
      const current = options.current();
      settle();
      if (current) {
        options.apply(current);
      }
    },
    settle,
  };
}
