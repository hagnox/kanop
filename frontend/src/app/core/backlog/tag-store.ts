// SPDX-License-Identifier: AGPL-3.0-only
import { Service, Signal, WritableSignal, effect, inject, signal, untracked } from '@angular/core';
import { Auth } from '../auth/auth';
import { Tag, tagKey } from '../../model/tag';
import { TagApi } from './tag-api';

/** Shown while the catalogue loads, and for a name the catalogue no longer has. */
export const UNKNOWN_TAG_COLOR = '#78909c';

/** How old a catalogue may be when a picker opens before it is read again. */
export const TAG_CATALOG_MAX_AGE_MS = 30_000;

/**
 * The tag catalogue of each project (its own and the global tags, archived ones included), read
 * once per project and shared by every chip and picker, so a card colours its tags without a call
 * of its own. The tag pages call `refresh` after a change, and the pickers when they open, since
 * a tag may have been added in another tab. Emptied when the signed-in user changes.
 */
@Service()
export class TagStore {
  private readonly api = inject(TagApi);
  private readonly catalogs = new Map<number, WritableSignal<ReadonlyMap<string, Tag> | null>>();
  private readonly failed = new Set<number>();
  private readonly readAt = new Map<number, number>();

  constructor() {
    const auth = inject(Auth);
    let user = untracked(() => auth.me()?.id);
    effect(() => {
      const id = auth.me()?.id;
      // Only a signed-in user leaving (sign-out, another account) drops what was read for them.
      if (user !== undefined && id !== user) {
        untracked(() => {
          this.catalogs.clear();
          this.failed.clear();
          this.readAt.clear();
        });
      }
      user = id;
    });
  }

  /** Tags by `tagKey` of their name; null until read. */
  catalog(projectId: number): Signal<ReadonlyMap<string, Tag> | null> {
    let catalog = this.catalogs.get(projectId);
    if (!catalog) {
      catalog = signal(null);
      this.catalogs.set(projectId, catalog);
      this.read(projectId, catalog);
    } else if (this.failed.has(projectId)) {
      this.read(projectId, catalog);
    }
    return catalog.asReadonly();
  }

  /** Null, after a change to the global tags, reads every project already read. */
  refresh(projectId: number | null): void {
    for (const [id, catalog] of this.catalogs) {
      if (projectId === null || id === projectId) {
        this.read(id, catalog);
      }
    }
  }

  /** For a picker opening: reads again a failed catalogue or one older than `TAG_CATALOG_MAX_AGE_MS`. */
  revalidate(projectId: number): void {
    const catalog = this.catalogs.get(projectId);
    const readAt = this.readAt.get(projectId);
    const old = readAt !== undefined && Date.now() - readAt > TAG_CATALOG_MAX_AGE_MS;
    if (catalog && (old || this.failed.has(projectId))) {
      this.read(projectId, catalog);
    }
  }

  private read(projectId: number, catalog: WritableSignal<ReadonlyMap<string, Tag> | null>): void {
    this.failed.delete(projectId);
    this.readAt.set(projectId, Date.now());
    this.api.list(projectId, undefined, true).subscribe({
      next: (tags) => catalog.set(new Map(tags.map((tag) => [tagKey(tag.name), tag]))),
      // Kept on the same signal, so the next page that asks retries and every holder gets the answer.
      error: () => this.failed.add(projectId),
    });
  }
}
