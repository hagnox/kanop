// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DocApi } from '../../../core/docs/doc-api';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocPageToReview } from '../../../model/doc';
import { DocTreeStore } from './doc-tree-store';

export type DocReviewsState = 'loading' | 'failed' | 'ready';

/**
 * The project's pages to review. The layout reads them while the code links app is active, for the
 * header counter; the review list reads them in any case, as an old link may open it with the app
 * off. Provided by the docs layout, so the counter, the list and the page share one copy.
 */
@Injectable()
export class DocReviewsStore {
  private readonly api = inject(DocApi);
  private readonly active = inject(DocContainer).codeLinks;
  private readonly projectId = inject(DocTreeStore).projectId;

  readonly state = signal<DocReviewsState>('loading');
  readonly pages = signal<DocPageToReview[]>([]);
  /** Null until the list is read. */
  readonly count = computed(() => (this.state() === 'ready' ? this.pages().length : null));
  /** The project whose list is on its way, null when none is. */
  private reading: number | null = null;

  constructor() {
    effect(() => {
      if (this.projectId() !== null && this.active()) {
        untracked(() => this.refresh());
      }
    });
  }

  load(): void {
    const projectId = this.projectId();
    if (projectId !== null) {
      this.read(projectId);
    }
  }

  /** Reads the list unless a read for the same project is already on its way. */
  refresh(): void {
    if (this.reading === null || this.reading !== this.projectId()) {
      this.load();
    }
  }

  reviewed(pageId: number): void {
    this.pages.update((pages) => pages.filter((page) => page.pageId !== pageId));
  }

  private read(projectId: number): void {
    this.state.set('loading');
    this.reading = projectId;
    this.api.listReviews(projectId).subscribe({
      next: (pages) => {
        if (projectId !== this.projectId()) {
          return;
        }
        this.reading = null;
        this.pages.set(pages);
        this.state.set('ready');
      },
      error: () => {
        if (projectId === this.projectId()) {
          this.reading = null;
          this.state.set('failed');
        }
      },
    });
  }
}
