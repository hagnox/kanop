// SPDX-License-Identifier: AGPL-3.0-only
import { Component, ElementRef, effect, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon, TuiNotificationService } from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading } from '@taiga-ui/kit';
import { apiError, errorMessage } from '../../../core/api-error';
import { pluralKey } from '../../../core/i18n/plural';
import { BRANCH_STATUS_BADGE, branchCounts, branchesAppearance } from '../../../core/scm/branch';
import { byRepositoryPath, safeUrl } from '../../../core/scm/dev-links';
import { ScmApi } from '../../../core/scm/scm-api';
import { StoryBranch, StoryBranchStatus } from '../../../model/scm';

const STATUS_ORDER: readonly StoryBranchStatus[] = ['CREATED', 'EXISTS', 'FAILED'];

/**
 * "Create branches" of a story's Development tab: one branch per repository (those of the story's
 * tasks, else every linked one), named by the project branch template, and the outcome per
 * repository. The parent shows it only to the team and when the project has linked repositories.
 */
@Component({
  imports: [TranslocoPipe, TuiBadge, TuiButton, TuiButtonLoading, TuiHint, TuiIcon],
  selector: 'kn-story-branches',
  styleUrl: './story-branches.scss',
  templateUrl: './story-branches.html',
})
export class StoryBranches {
  private readonly api = inject(ScmApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly projectId = input.required<number>();
  readonly storyId = input.required<number>();
  /** Branches were created or found: the development links changed. */
  readonly created = output<void>();

  protected readonly badge = BRANCH_STATUS_BADGE;
  protected readonly creating = signal(false);
  protected readonly results = signal<StoryBranch[]>([]);

  constructor() {
    effect(() => {
      this.storyId();
      this.results.set([]);
    });
  }

  /** Also run from the story "..." menu, once the tab is shown. */
  create(): void {
    if (this.creating()) {
      return;
    }
    this.host
      .querySelector<HTMLElement>('[data-testid="kn-story-branches-create-button"]')
      ?.focus();
    this.creating.set(true);
    this.api.createStoryBranches(this.projectId(), this.storyId()).subscribe({
      next: (results) => {
        this.creating.set(false);
        this.results.set([...results].sort(byRepositoryPath));
        const counts = branchCounts(results);
        if (results.length === 0) {
          return;
        }
        this.notifications
          .open(this.summary(counts), { appearance: branchesAppearance(counts) })
          .subscribe();
        if (counts.CREATED + counts.EXISTS > 0) {
          this.created.emit();
        }
      },
      error: (error: unknown) => {
        this.creating.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  protected url(result: StoryBranch): string | null {
    return result.status === 'FAILED' ? null : safeUrl(result.url);
  }

  protected reason(result: StoryBranch): string {
    return errorMessage(this.transloco, result.code ?? 'UNKNOWN');
  }

  /** "2 branches created, 1 already existed, 1 failed". */
  private summary(counts: Record<StoryBranchStatus, number>): string {
    return STATUS_ORDER.filter((status) => counts[status] > 0)
      .map((status) =>
        this.transloco.translate(
          pluralKey(this.transloco, `devLinks.branches.count.${status}`, counts[status]),
          { count: counts[status] },
        ),
      )
      .join(', ');
  }
}
