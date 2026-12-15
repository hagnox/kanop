// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiIcon, TuiNotification } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { formatDate } from '../../../core/planning/format';
import { PortfolioApi } from '../../../core/portfolio/portfolio-api';
import { projectList } from '../../../core/portfolio/project-list';
import { ChartSeries, formatDay } from '../../../core/reports/report-chart';
import { Portfolio } from '../../../model/portfolio';
import { ReportChart } from '../../projects/report-chart/report-chart';

/**
 * Points done per sprint, one line per project of the portfolio, on the sprints' start dates:
 * projects whose sprints are aligned share their points on the axis.
 */
@Component({
  imports: [ReportChart, TranslocoPipe, TuiBlockStatus, TuiIcon, TuiNotification, TuiSkeleton],
  selector: 'kn-portfolio-progress',
  styleUrl: './portfolio-progress.scss',
  templateUrl: './portfolio-progress.html',
})
export class PortfolioProgress {
  private readonly api = inject(PortfolioApi);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly portfolio = input.required<Portfolio>();

  protected readonly progress = rxResource({
    params: () => this.portfolio(),
    stream: ({ params }) => this.api.progress(params.id),
  });

  private readonly projects = computed(() =>
    this.progress.hasValue()
      ? [...this.progress.value().projects].sort((a, b) => a.name.localeCompare(b.name))
      : [],
  );
  private readonly dates = computed(() =>
    [
      ...new Set(
        this.projects().flatMap((project) => project.sprints.map((sprint) => sprint.startDate)),
      ),
    ].sort(),
  );
  protected readonly categories = computed(() =>
    this.dates().map((date) => formatDate(date, this.lang())),
  );
  protected readonly shortCategories = computed(() =>
    this.dates().map((date) => formatDay(date, this.lang())),
  );
  protected readonly series = computed<ChartSeries[]>(() =>
    this.projects()
      .filter((project) => project.sprints.length > 0)
      .map((project) => {
        const points = new Map(
          project.sprints.map((sprint) => [sprint.startDate, sprint.donePoints]),
        );
        return {
          id: project.pkey,
          label: project.name,
          values: this.dates().map((date) => points.get(date) ?? null),
        };
      }),
  );
  /** Kanban projects, and Scrum ones with no sprint started yet, have no line. */
  protected readonly withoutSprints = computed(() =>
    projectList(
      this.projects().filter((project) => project.sprints.length === 0),
      this.lang(),
    ),
  );
}
