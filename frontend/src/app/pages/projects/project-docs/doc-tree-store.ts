// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { applyToList } from '../../../core/events/live-list';
import { RESET_EVENT } from '../../../core/events/wire';
import { DocApi } from '../../../core/docs/doc-api';
import { instanceKey } from '../../../core/instance-key';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocTarget, sameTarget, targetKey } from '../../../core/docs/doc-target';
import { DocPageMoveRequest, DocPageNode } from '../../../model/doc';
import { KanopEvent } from '../../../model/event';
import { ancestorIds, applyMove, buildTree, descendantIds } from './doc-tree-model';

export const DOC_EXPANDED_STORAGE_KEY = 'kn-docs-expanded';

/**
 * The page tree of the open project or space, kept current by the `docPage` events, and which
 * pages are open in it (remembered per project or space in the browser). Provided by the docs layout, so the tree,
 * the home and the page share one copy.
 */
@Injectable()
export class DocTreeStore {
  private readonly api = inject(DocApi);
  private readonly container = inject(DocContainer);

  readonly target = computed(() => this.container.target(), { equal: sameTarget });
  /** The project's id, null in a documentation space: for what projects only have. */
  readonly projectId = computed(() => {
    const target = this.target();
    return typeof target === 'number' ? target : null;
  });
  readonly projectType = this.container.projectType;
  readonly pages = signal<readonly DocPageNode[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly tree = computed(() => buildTree(this.pages()));
  readonly expanded = signal<ReadonlySet<number>>(new Set());
  /** The page open in the docs space, set by the layout from the route. */
  readonly selectedId = signal<number | null>(null);

  constructor() {
    effect(() => {
      const target = this.target();
      untracked(() => {
        this.pages.set([]);
        this.expanded.set(target === null ? new Set() : readExpanded(target));
        if (target !== null) {
          this.load(target);
        }
      });
    });
    this.container.onEvents('docPage', (event, target) => this.onEvent(event, target));
  }

  load(target = this.target()): void {
    if (target === null) {
      return;
    }
    this.loading.set(true);
    this.failed.set(false);
    this.api.listPages(target).subscribe({
      next: (pages) => {
        if (sameTarget(this.target(), target)) {
          this.pages.set(pages);
          this.loading.set(false);
        }
      },
      error: () => {
        if (sameTarget(this.target(), target)) {
          this.loading.set(false);
          this.failed.set(true);
        }
      },
    });
  }

  find(pageId: number): DocPageNode | null {
    return this.pages().find((page) => page.id === pageId) ?? null;
  }

  /** Puts the page in place of its current row, or adds it. */
  upsert(page: DocPageNode): void {
    this.pages.update((pages) =>
      pages.some((item) => item.id === page.id)
        ? pages.map((item) => (item.id === page.id ? page : item))
        : [...pages, page],
    );
  }

  /** Drops the page and its sub-pages, as the server's delete does. */
  remove(pageId: number): void {
    this.pages.update((pages) => {
      const gone = descendantIds(pages, pageId).add(pageId);
      return pages.filter((page) => !gone.has(page.id));
    });
  }

  move(pageId: number, request: DocPageMoveRequest): void {
    this.pages.update((pages) => applyMove(pages, pageId, request));
  }

  isExpanded(pageId: number): boolean {
    return this.expanded().has(pageId);
  }

  setExpanded(pageId: number, open: boolean): void {
    if (this.isExpanded(pageId) === open) {
      return;
    }
    const next = new Set(this.expanded());
    if (open) {
      next.add(pageId);
    } else {
      next.delete(pageId);
    }
    this.saveExpanded(next);
  }

  /** Opens the page's ancestors so that its row is visible, and the page itself on its sub-pages. */
  reveal(pageId: number): void {
    const pages = this.pages();
    const ids = ancestorIds(pages, pageId);
    if (pages.some((page) => page.parentId === pageId)) {
      ids.push(pageId);
    }
    const hidden = ids.filter((id) => !this.isExpanded(id));
    if (hidden.length > 0) {
      this.saveExpanded(new Set([...this.expanded(), ...hidden]));
    }
  }

  private saveExpanded(ids: ReadonlySet<number>): void {
    this.expanded.set(ids);
    const target = this.target();
    if (target !== null) {
      writeExpanded(target, ids);
    }
  }

  private onEvent(event: KanopEvent, target: DocTarget): void {
    if (event.type === RESET_EVENT) {
      this.load(target);
      return;
    }
    if (event.change === 'deleted' && event.id !== null) {
      this.remove(event.id);
      return;
    }
    this.pages.update((pages) => applyToList(pages, event as KanopEvent<DocPageNode>));
  }
}

function storageKey(target: DocTarget): string {
  return instanceKey(`${DOC_EXPANDED_STORAGE_KEY}-${targetKey(target)}`);
}

function readExpanded(target: DocTarget): Set<number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(target)) ?? '[]');
    return new Set(
      Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isInteger(id)) : [],
    );
  } catch {
    return new Set();
  }
}

function writeExpanded(target: DocTarget, ids: ReadonlySet<number>): void {
  try {
    localStorage.setItem(storageKey(target), JSON.stringify([...ids]));
  } catch {
    // Storage blocked (private window): the open pages are then remembered for this visit only.
  }
}
