// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiTitle } from '@taiga-ui/core';
import { TuiBadge, TuiProgress, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { forkJoin } from 'rxjs';
import { apiError } from '../../../core/api-error';
import { ReleaseApi } from '../../../core/planning/release-api';
import { SprintApi } from '../../../core/planning/sprint-api';
import {
  Release,
  Sprint,
  planningStateAppearance,
  planningStateIcon,
} from '../../../model/planning';
import { PortfolioProject } from '../../../model/portfolio';

/**
 * One project of a portfolio: its current release with the share of its points done, and its
 * current sprint with its stories done. A member of the portfolio may have no access to the
 * project itself: the card then says so.
 */
@Component({
  imports: [
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiCardLarge,
    TuiHint,
    TuiHeader,
    TuiProgress,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-portfolio-project-card',
  styleUrl: './portfolio-project-card.scss',
  templateUrl: './portfolio-project-card.html',
})
export class PortfolioProjectCard {
  private readonly releases = inject(ReleaseApi);
  private readonly sprints = inject(SprintApi);

  readonly project = input.required<PortfolioProject>();
  protected readonly stateAppearance = planningStateAppearance;
  protected readonly stateIcon = planningStateIcon;

  protected readonly plan = rxResource({
    params: () => this.project().id,
    stream: ({ params: id }) =>
      forkJoin({ releases: this.releases.list(id), sprints: this.sprints.list(id) }),
  });
  private readonly failure = computed(() => {
    const error = this.plan.error();
    const cause =
      error instanceof HttpErrorResponse ? error : (error as { cause?: unknown })?.cause;
    return cause instanceof HttpErrorResponse ? cause : null;
  });
  /** 403 or 404: the member has no access to the project itself. */
  protected readonly noAccess = computed(() => {
    const status = this.failure()?.status;
    return status === 403 || status === 404;
  });
  /** A Kanban project has no releases or sprints: the server refuses to list them. */
  protected readonly kanban = computed(
    () => apiError(this.failure()).code === 'PROJECT_TYPE_MISMATCH',
  );
  protected readonly release = computed(() => {
    const releases = this.plan.hasValue() ? this.plan.value().releases : [];
    return currentOf(releases);
  });
  protected readonly sprint = computed(() => {
    const sprints = this.plan.hasValue() ? this.plan.value().sprints : [];
    const release = this.release();
    return currentOf(release ? sprints.filter((s) => s.releaseId === release.id) : sprints);
  });
}

/** The timebox in progress, or else the next one to start. */
function currentOf<T extends Release | Sprint>(timeboxes: readonly T[]): T | null {
  return (
    timeboxes.find((timebox) => timebox.state === 'IN_PROGRESS') ??
    timeboxes.find((timebox) => timebox.state === 'WAIT') ??
    null
  );
}
