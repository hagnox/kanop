// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../auth/auth';
import { ProjectContext } from './project-context';
import { ProjectRef, isProjectRef, projectRefOf } from './project-ref';
import { instanceKey } from '../instance-key';

export const LAST_PROJECT_STORAGE_KEY = 'kn-last-project';

export interface RememberedProject {
  userId: number;
  id: number;
  pkey: string;
  name: string;
  /** Last page of the project the user saw, query included (sprint, open story...). */
  url: string;
}

/** Project of a project page url (`/projects/KAN/board?..` -> `KAN`), else null. */
export function projectRefOfUrl(url: string): ProjectRef | null {
  const match = /^\/projects\/([^/?#]+)(?:[/?#]|$)/.exec(url);
  return match ? projectRefOf(match[1]) : null;
}

function isProjectUrl(project: { id: number; pkey: string }, url: string): boolean {
  const ref = projectRefOfUrl(url);
  return ref !== null && isProjectRef(project, ref);
}

function read(): RememberedProject | null {
  try {
    const raw = localStorage.getItem(instanceKey(LAST_PROJECT_STORAGE_KEY));
    const value = raw ? (JSON.parse(raw) as Partial<RememberedProject>) : null;
    return value &&
      typeof value.userId === 'number' &&
      typeof value.id === 'number' &&
      typeof value.name === 'string' &&
      typeof value.pkey === 'string' &&
      typeof value.url === 'string' &&
      isProjectUrl(value as RememberedProject, value.url)
      ? (value as RememberedProject)
      : null;
  } catch {
    return null;
  }
}

function write(value: RememberedProject | null): void {
  try {
    if (value) {
      localStorage.setItem(instanceKey(LAST_PROJECT_STORAGE_KEY), JSON.stringify(value));
    } else {
      localStorage.removeItem(instanceKey(LAST_PROJECT_STORAGE_KEY));
    }
  } catch {
    // Storage blocked (private mode, quota): the link then only lasts for this session.
  }
}

/**
 * The project the user last worked in, so pages outside a project (profile, notifications) can
 * lead back to it. Kept per viewer in Web Storage and only shown to the user who stored it.
 */
@Service()
export class LastProject {
  private readonly auth = inject(Auth);
  private readonly context = inject(ProjectContext);
  private readonly router = inject(Router);

  private readonly stored = signal<RememberedProject | null>(read());
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly project = computed(() => {
    const stored = this.stored();
    const me = this.auth.me();
    return stored && me && stored.userId === me.id ? stored : null;
  });

  readonly link = computed<UrlTree | null>(() => {
    const project = this.project();
    return project ? this.router.parseUrl(project.url) : null;
  });

  constructor() {
    effect(() => {
      const project = this.context.project();
      const me = this.auth.me();
      const url = this.url();
      if (project && me && isProjectUrl(project, url)) {
        this.remember({
          userId: me.id,
          id: project.id,
          pkey: project.pkey,
          name: project.name,
          url,
        });
      }
    });
    // Sign out (or an expired session) forgets the project, whatever the last navigation wrote
    // while the logout request was in flight (a project page may still update its query then).
    let signedIn = false;
    effect(() => {
      const me = this.auth.me();
      if (signedIn && !me) {
        this.forget();
      }
      signedIn = me !== null;
    });
    effect(() => {
      const stored = this.stored();
      if (this.context.notFound() && stored && isProjectUrl(stored, this.url())) {
        this.forget();
      }
    });
  }

  forget(): void {
    this.stored.set(null);
    write(null);
  }

  /** Reads `stored` untracked: the recording effect must not run again because `forget()` cleared it. */
  private remember(value: RememberedProject): void {
    const current = untracked(this.stored);
    if (
      current?.userId === value.userId &&
      current.id === value.id &&
      current.url === value.url &&
      current.name === value.name
    ) {
      return;
    }
    this.stored.set(value);
    write(value);
  }
}
