// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, Service, Signal, computed, inject, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/** One entry of the header "Create" menu. */
export interface CreateAction {
  id: string;
  label: string;
  icon: string;
  /** Shown only while true (rights, a running sprint...). */
  available: Signal<boolean>;
  run(): void;
}

/**
 * What the header "Create" menu offers. The shell lives in core and cannot open page dialogs, so the
 * screen that knows how to create something (the project layout) registers its actions here for as
 * long as it lives.
 */
@Service()
export class CreateActions {
  private readonly registered = signal<readonly CreateAction[]>([]);

  private readonly createdIds = new Subject<string>();

  readonly actions = computed(() => this.registered().filter((action) => action.available()));
  /**
   * Ids of the actions that created something. The live feed leaves out the user's own changes, so
   * the page on screen (backlog, board) listens here to show what the menu created.
   */
  readonly created: Observable<string> = this.createdIds.asObservable();

  register(actions: readonly CreateAction[], destroyRef = inject(DestroyRef)): void {
    this.registered.update((current) => [...current, ...actions]);
    destroyRef.onDestroy(() =>
      this.registered.update((current) => current.filter((action) => !actions.includes(action))),
    );
  }

  /** Runs an available action, for a page that offers the same creation as a button of its own. */
  run(id: string): void {
    this.actions()
      .find((action) => action.id === id)
      ?.run();
  }

  announceCreated(id: string): void {
    this.createdIds.next(id);
  }
}
