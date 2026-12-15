// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, Signal, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subject, defer, finalize, takeUntil, tap } from 'rxjs';
import { KanopEvent } from '../../model/event';
import { DragSession } from '../drag/drag-session';
import { onProjectEvents } from './live-events';
import { RESET_EVENT } from './wire';

export interface LiveFeedOptions {
  /** The project the screen shows, null while there is none. */
  readonly projectId: Signal<number | null>;
  /** Applies one change of the project to the screen's lists. */
  readonly apply: (event: KanopEvent) => void;
  /** Events were missed (`reset`): the screen reads what it shows again. */
  readonly reset: () => void;
}

/** Runs a read through {@link LiveFeed.during}, first cancelling the previous read of its kind. */
export type LatestRead = <T>(read: Observable<T>) => Observable<T>;

/** Runs a write through {@link LiveFeed.during}; `apply` gets its answer when it still holds. */
export type LatestWrite = <T>(write: Observable<T>, apply: (answer: T) => void) => Observable<T>;

export interface LiveFeed {
  /**
   * A read of the screen's lists. Its answer lands between drags, and the events are held while
   * it runs: the answer replaces the lists and may predate a change received meanwhile, so the
   * held events are applied on top of it.
   */
  during<T>(read: Observable<T>): Observable<T>;
  /**
   * One kind of read whose latest wins: starting one cancels the one in flight (it completes
   * without its answer), so an older answer never lands after a newer one (a `reset` reload
   * during a user's refresh). Create one per kind of read, in a field.
   */
  latest(): LatestRead;
  /**
   * One kind of write whose answer is the new state of what `reads` reads (a rank answers the
   * ordered list). The write is never cancelled (it must finish and report its error); its answer
   * goes to `apply` only for the latest write of the kind, and only when no read of `reads` ran
   * alongside it: such a read may predate the write's commit, so `reread` reads again instead.
   * Create one per kind of write, in a field, after the reads it guards.
   */
  latestWrite(reads: LatestRead, reread: () => void): LatestWrite;
}

/**
 * The project events of a screen showing lists (task board, Kanban, planning; push.md R.4), in
 * order. Nothing changes the lists during a drag: the CDK measures every connected list when the
 * drag starts, so a card added, moved or removed anywhere (not only in the dragged card's lists)
 * would put the slot and the drop at the wrong place. Events wait for the drop or the cancel
 * ({@link onProjectEvents}), and so do the answers of the screen's reads. A `reset` among the
 * events held by a read replaces them all (the screen reads everything again); after a drag they
 * come one by one, so the ones before a `reset` are applied, then replaced by its reload. Call it
 * in an injection context; nothing is applied once the screen is gone.
 */
export function liveFeed({ projectId, apply, reset }: LiveFeedOptions): LiveFeed {
  const drag = inject(DragSession);
  const reads = signal(0);
  let queue: { event: KanopEvent; projectId: number }[] = [];
  const afterDrop: (() => void)[] = [];
  // A read still running when the screen goes ends later: it must not apply or reload anything.
  let destroyed = false;
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    queue = [];
    afterDrop.length = 0;
  });

  const flush = (): void =>
    untracked(() => {
      if (destroyed || reads() > 0 || queue.length === 0) {
        return;
      }
      const shown = projectId();
      const batch = queue
        .filter((held) => held.projectId === shown || held.event.type === RESET_EVENT)
        .map((held) => held.event);
      queue = [];
      if (batch.some((event) => event.type === RESET_EVENT)) {
        reset();
        return;
      }
      for (const event of batch) {
        apply(event);
      }
    });

  onProjectEvents(projectId, undefined, (event, id) => {
    queue.push({ event, projectId: id });
    flush();
  });

  // Behind the answers already waiting for the drop, in order, until the effect runs them.
  const whenDropped = (notify: () => void): void => {
    if (!destroyed && (untracked(drag.active) || afterDrop.length > 0)) {
      afterDrop.push(notify);
    } else {
      notify();
    }
  };
  effect(() => {
    if (!drag.active()) {
      untracked(() => afterDrop.splice(0).forEach((notify) => notify()));
    }
  });

  const during = <T>(read: Observable<T>): Observable<T> =>
    defer(() => {
      reads.update((count) => count + 1);
      return new Observable<T>((subscriber) =>
        read.subscribe({
          next: (value) => whenDropped(() => subscriber.next(value)),
          error: (error: unknown) => whenDropped(() => subscriber.error(error)),
          complete: () => whenDropped(() => subscriber.complete()),
        }),
      ).pipe(
        finalize(() => {
          reads.update((count) => count - 1);
          flush();
        }),
      );
    });

  const readStates = new WeakMap<LatestRead, { starts: number; running: number }>();

  return {
    during,
    latest: () => {
      const started = new Subject<void>();
      const state = { starts: 0, running: 0 };
      const latest: LatestRead = <T>(read: Observable<T>) =>
        defer(() => {
          started.next();
          state.starts++;
          state.running++;
          return during(read).pipe(
            takeUntil(started),
            finalize(() => state.running--),
          );
        });
      readStates.set(latest, state);
      return latest;
    },
    latestWrite: (reads, reread) => {
      const state = readStates.get(reads);
      if (!state) {
        throw new Error('latestWrite needs a read of this feed (latest())');
      }
      let last = 0;
      return <T>(write: Observable<T>, applyAnswer: (answer: T) => void) =>
        defer(() => {
          const id = ++last;
          const starts = state.starts;
          const overlapped = state.running > 0;
          return during(write).pipe(
            tap((answer) => {
              if (id !== last) {
                return;
              }
              if (overlapped || state.starts !== starts) {
                reread();
              } else {
                applyAnswer(answer);
              }
            }),
          );
        });
    },
  };
}
