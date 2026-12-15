// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiIcon, TuiLink, TuiNotificationService, TuiTitle } from '@taiga-ui/core';
import { TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../../core/api-error';
import { DocApi } from '../../../../core/docs/doc-api';
import { ProjectContext } from '../../../../core/project/project-context';
import { DocPageToReview } from '../../../../model/doc';
import { DocReviewLinks } from '../doc-review-links/doc-review-links';
import { DocReviewsStore } from '../doc-reviews-store';
import { DocTreeStore } from '../doc-tree-store';

/**
 * The pages of the project whose linked code changed since they were last reviewed, with the merged
 * requests that changed it. Team members mark a page reviewed here; stakeholders read the list.
 */
@Component({
  imports: [
    DocReviewLinks,
    RouterLink,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiHeader,
    TuiIcon,
    TuiLink,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-docs-reviews',
  styleUrl: './docs-reviews.scss',
  templateUrl: './docs-reviews.html',
})
export class DocsReviews {
  private readonly api = inject(DocApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly projectId = inject(DocTreeStore).projectId;
  private readonly store = inject(DocReviewsStore);
  protected readonly canWrite = inject(ProjectContext).canTeamWrite;
  protected readonly state = this.store.state;
  protected readonly pages = this.store.pages;
  protected readonly marking = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    // Reads what was merged since the layout read the list, or the list itself with the app off.
    this.store.refresh();
  }

  protected reload(): void {
    this.store.load();
  }

  protected markReviewed(page: DocPageToReview): void {
    const projectId = this.projectId();
    if (projectId === null || this.marking() !== null) {
      return;
    }
    this.marking.set(page.pageId);
    this.api.markReviewed(projectId, page.pageId).subscribe({
      next: () => {
        this.marking.set(null);
        this.store.reviewed(page.pageId);
      },
      error: (error: unknown) => {
        this.marking.set(null);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('docs.codeLink.reviewFailed'),
          })
          .subscribe();
      },
    });
  }
}
