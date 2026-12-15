// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, viewChild } from '@angular/core';
import { CommentTarget } from '../../../../../model/comment';
import { DocPage } from '../../../../../model/doc';
import { CommentThread } from '../../../../../shared/comment-thread/comment-thread';
import { DocTreeStore } from '../../doc-tree-store';

/** The comment thread of a page. */
@Component({
  imports: [CommentThread],
  selector: 'kn-doc-page-comments',
  styleUrl: './doc-page-comments.scss',
  templateUrl: './doc-page-comments.html',
})
export class DocPageComments {
  private readonly thread = viewChild(CommentThread);

  readonly page = input.required<DocPage>();
  /** The reader may comment (stakeholders included). */
  readonly writable = input(false);

  private readonly store = inject(DocTreeStore);
  protected readonly projectId = this.store.projectId;
  protected readonly spaceId = computed(() => {
    const target = this.store.target();
    return target === null || typeof target === 'number' ? null : target.space;
  });
  // Every re-read of the page is a new object: keep the target while the page stays the same.
  protected readonly target = computed<CommentTarget>(
    () => ({ type: 'DOC_PAGE', id: this.page().id }),
    { equal: (a, b) => a.id === b.id },
  );

  /** A comment draft or edit would be lost by leaving the page. */
  dirty(): boolean {
    return this.thread()?.dirty() ?? false;
  }
}
