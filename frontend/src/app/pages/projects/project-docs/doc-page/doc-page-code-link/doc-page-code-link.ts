// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, input, model, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiIcon,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiChip } from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { apiError, errorMessage } from '../../../../../core/api-error';
import { discardGuardOptions } from '../../../../../core/discard-guard';
import { DocApi } from '../../../../../core/docs/doc-api';
import { DocPageCodeLink } from '../../../../../model/doc';
import { DocReviewLinks } from '../../doc-review-links/doc-review-links';
import { DocReviewsStore } from '../../doc-reviews-store';
import { DocTreeStore } from '../../doc-tree-store';
import {
  DocCodeLinkDialog,
  DocCodeLinkDialogData,
  DocCodeLinkResult,
} from '../doc-code-link-dialog/doc-code-link-dialog';

const DIALOG = new PolymorpheusComponent(DocCodeLinkDialog);
/** Up to this many paths show on the line; past it, the first three and a chip for the rest. */
const SHOWN_PATHS = 4;

/**
 * The code a page documents: its repository and paths, and the merged requests that changed them
 * since the page was last reviewed. Writers mark the page reviewed; in write mode, with the app
 * active, they link the page to code or change the link. A link stays readable when the app is off.
 */
@Component({
  imports: [
    DocReviewLinks,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChip,
    TuiDropdown,
    TuiIcon,
    TuiLink,
    TuiNotification,
    TuiTitle,
  ],
  selector: 'kn-doc-page-code-link',
  styleUrl: './doc-page-code-link.scss',
  templateUrl: './doc-page-code-link.html',
})
export class DocPageCodeLinkPanel {
  readonly pageId = input.required<number>();
  /** Marks the page reviewed (team members, not stakeholders). */
  readonly writable = input(false);
  /** Offers to link the page or change its link: write mode with the app active. */
  readonly editable = input(false);
  /** The page's link once loaded; null while loading or when it could not be read. */
  readonly link = model<DocPageCodeLink | null>(null);

  private readonly api = inject(DocApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly projectId = inject(DocTreeStore).projectId;
  private readonly reviews = inject(DocReviewsStore);
  protected readonly failed = signal(false);
  protected readonly marking = signal(false);
  protected readonly morePathsOpen = signal(false);

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const pageId = this.pageId();
      if (projectId !== null) {
        untracked(() => this.load(projectId, pageId));
      }
    });
  }

  protected reload(): void {
    const projectId = this.projectId();
    if (projectId !== null) {
      this.load(projectId, this.pageId());
    }
  }

  protected shownPaths(link: DocPageCodeLink): string[] {
    return link.paths.length <= SHOWN_PATHS ? link.paths : link.paths.slice(0, SHOWN_PATHS - 1);
  }

  protected morePaths(link: DocPageCodeLink): string[] {
    return link.paths.slice(this.shownPaths(link).length);
  }

  protected edit(link: DocPageCodeLink): void {
    const projectId = this.projectId();
    if (projectId === null) {
      return;
    }
    this.dialogs
      .open<DocCodeLinkResult>(DIALOG, {
        label: this.transloco.translate(
          link.repositoryId === null ? 'docs.codeLink.addTitle' : 'docs.codeLink.editTitle',
        ),
        size: 'm',
        data: { projectId, pageId: link.pageId, link } satisfies DocCodeLinkDialogData,
        ...discardGuardOptions(this.dialogs, this.transloco),
      })
      .subscribe((result) => {
        this.link.set(result ?? unlinked(link.pageId));
        // Changing the repository or removing the link drops the page's pending reviews.
        this.reviews.load();
        this.notifications
          .open(
            this.transloco.translate(result ? 'docs.codeLink.saved' : 'docs.codeLink.removed'),
            {
              appearance: 'positive',
            },
          )
          .subscribe();
      });
  }

  protected markReviewed(link: DocPageCodeLink): void {
    const projectId = this.projectId();
    if (projectId === null || this.marking()) {
      return;
    }
    this.marking.set(true);
    this.api.markReviewed(projectId, link.pageId).subscribe({
      next: (reviewed) => {
        this.marking.set(false);
        this.link.set(reviewed);
        this.reviews.reviewed(reviewed.pageId);
      },
      error: (error: unknown) => {
        this.marking.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), {
            appearance: 'negative',
            label: this.transloco.translate('docs.codeLink.reviewFailed'),
          })
          .subscribe();
      },
    });
  }

  private load(projectId: number, pageId: number): void {
    this.failed.set(false);
    this.link.set(null);
    this.api.getCodeLink(projectId, pageId).subscribe({
      next: (link) => {
        if (link.pageId === this.pageId()) {
          this.link.set(link);
        }
      },
      error: () => this.failed.set(true),
    });
  }
}

/** What the server answers for a page without link. */
function unlinked(pageId: number): DocPageCodeLink {
  return {
    pageId,
    repositoryId: null,
    repositoryPath: null,
    repositoryWebUrl: null,
    paths: [],
    toReview: false,
    reviews: [],
    updatedAt: null,
    updatedBy: null,
  };
}
