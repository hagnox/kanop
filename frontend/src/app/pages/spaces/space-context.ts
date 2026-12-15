// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { DocSpaceApi } from '../../core/docs/doc-space-api';
import { Events } from '../../core/events/events';
import { onSpaceEvents } from '../../core/events/live-events';
import { RESET_EVENT } from '../../core/events/wire';
import { DocSpace } from '../../model/doc-space';
import { userName } from '../../model/user';

export type SpaceLoad = 'loading' | 'ready' | 'missing' | 'failed';

/**
 * The documentation space open at `/spaces/<key>` and the caller's role in it, kept current by
 * the space and membership events. Provided by the space route's component.
 */
@Injectable()
export class SpaceContext {
  private readonly api = inject(DocSpaceApi);
  private readonly auth = inject(Auth);
  private names: Observable<ReadonlyMap<number, string>> | null = null;

  readonly space = signal<DocSpace | null>(null);
  readonly state = signal<SpaceLoad>('loading');
  private requestedKey: string | null = null;

  private readonly admin = computed(() => this.auth.me()?.admin ?? false);
  readonly canManage = computed(() => this.admin() || this.space()?.role === 'MANAGER');
  readonly canWrite = computed(() => this.canManage() || this.space()?.role === 'WRITER');

  constructor() {
    const events = inject(Events);
    // A role change reaches the member alone, with the space and the new role; a removal has no
    // item, and the space may still be readable to an administrator.
    events
      .onUser('docSpaceMembership.changed')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event.spaceId == null || event.spaceId !== this.space()?.id) {
          return;
        }
        if (event.item) {
          this.space.set(event.item as DocSpace);
        } else {
          this.refresh();
        }
      });
    onSpaceEvents(
      () => this.space()?.id ?? null,
      'docSpace',
      (event) => {
        if (event.type === RESET_EVENT) {
          this.refresh();
        } else if (event.change === 'deleted') {
          this.space.set(null);
          this.state.set('missing');
        } else if (event.item) {
          const role = this.space()?.role ?? null;
          this.space.set({ ...(event.item as DocSpace), role });
        }
      },
    );
  }

  /** Opens the space of `key`; a number is the id of an old link. */
  open(key: string): void {
    this.requestedKey = key;
    this.state.set('loading');
    this.names = null;
    this.api.list().subscribe({
      next: (spaces) => {
        if (this.requestedKey !== key) {
          return;
        }
        const space = spaces.find((item) => item.key === key || String(item.id) === key) ?? null;
        this.space.set(space);
        this.state.set(space ? 'ready' : 'missing');
      },
      error: () => {
        if (this.requestedKey === key) {
          this.state.set('failed');
        }
      },
    });
  }

  /** Loads the space again from scratch, after a failed load. */
  reload(): void {
    if (this.requestedKey !== null) {
      this.open(this.space()?.key ?? this.requestedKey);
    }
  }

  /**
   * Reads the space again while it stays shown: the docs below keep their tree, page and drafts.
   * Only a space that is gone changes the state; a failed read keeps what is shown.
   */
  refresh(): void {
    const current = this.space();
    if (current === null || this.state() !== 'ready') {
      this.reload();
      return;
    }
    const key = this.requestedKey;
    this.api.list().subscribe({
      next: (spaces) => {
        if (this.requestedKey !== key) {
          return;
        }
        const space = spaces.find((item) => item.id === current.id) ?? null;
        if (space) {
          this.space.set(space);
        } else {
          this.space.set(null);
          this.state.set('missing');
        }
      },
      error: () => undefined,
    });
  }

  /** After a rename by this user. */
  update(space: DocSpace): void {
    this.space.set(space);
  }

  actorName(actorId: number | null): Observable<string | null> {
    const space = this.space();
    if (actorId === null || !space) {
      return of(null);
    }
    const me = this.auth.me();
    if (me?.id === actorId) {
      return of(userName(me));
    }
    this.names ??= this.api.members(space.id).pipe(
      map((members) => new Map(members.map((member) => [member.user.id, userName(member.user)]))),
      catchError(() => of(new Map<number, string>())),
      shareReplay(1),
    );
    return this.names.pipe(map((names) => names.get(actorId) ?? null));
  }
}
