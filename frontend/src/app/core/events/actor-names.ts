// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { userName } from '../../model/user';
import { Auth } from '../auth/auth';
import { ProjectApi } from '../project/project-api';

type Names = ReadonlyMap<number, string>;

/** A list younger than this is trusted for an unknown id too: a burst of notices reads it once. */
export const MEMBERS_FRESH_MS = 10_000;

interface Read {
  readonly names: Observable<Names>;
  readonly at: number;
}

/**
 * Display names of the authors of project events (`actorId`), for notices such as "Changed by
 * Alice". Names come from the project's members, read once per project and again when an id is
 * unknown (someone who just joined) and the list is no longer fresh.
 */
@Service()
export class ActorNames {
  private readonly api = inject(ProjectApi);
  private readonly auth = inject(Auth);
  private readonly reads = new Map<number, Read>();

  /** Null when the author is unknown: no actor (a server job), not a member, or a failed read. */
  of(projectId: number, actorId: number | null): Observable<string | null> {
    if (actorId === null) {
      return of(null);
    }
    const me = this.auth.me();
    if (me?.id === actorId) {
      return of(userName(me));
    }
    return new Observable<string | null>((subscriber) => {
      const lookup = (names: Names, retry: boolean): void => {
        const name = names.get(actorId);
        if (name !== undefined || !retry) {
          subscriber.next(name ?? null);
          subscriber.complete();
          return;
        }
        this.read(projectId).subscribe((fresh) => lookup(fresh, false));
      };
      const cached = this.reads.get(projectId);
      const stale = cached !== undefined && Date.now() - cached.at >= MEMBERS_FRESH_MS;
      const subscription = (cached?.names ?? this.read(projectId)).subscribe((names) =>
        lookup(names, stale),
      );
      return () => subscription.unsubscribe();
    });
  }

  private read(projectId: number): Observable<Names> {
    const names = this.api.members(projectId).pipe(
      map((members) => new Map(members.map((member) => [member.user.id, userName(member.user)]))),
      catchError(() => {
        this.reads.delete(projectId);
        return of(new Map<number, string>());
      }),
      shareReplay(1),
    );
    this.reads.set(projectId, { names, at: Date.now() });
    return names;
  }
}
