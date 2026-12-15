// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiIcon } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { StoryState } from '../../../model/backlog';
import { ChartSeries } from '../../../core/reports/report-chart';
import { CumulativeFlowPoint } from '../../../model/report';
import { ReportChart } from '../report-chart/report-chart';

type CountField = 'done' | 'inProgress' | 'planned' | 'estimated' | 'accepted' | 'suggested';

/** Done at the bottom of the pile, as in the legacy chart. */
const STATES: readonly { state: StoryState; field: CountField }[] = [
  { state: 'DONE', field: 'done' },
  { state: 'IN_PROGRESS', field: 'inProgress' },
  { state: 'PLANNED', field: 'planned' },
  { state: 'ESTIMATED', field: 'estimated' },
  { state: 'ACCEPTED', field: 'accepted' },
  { state: 'SUGGESTED', field: 'suggested' },
];

/** Legacy cumulative flow: the project's stories per state at each release start and sprint close. */
@Component({
  imports: [ReportChart, TranslocoPipe, TuiBlockStatus, TuiIcon],
  selector: 'kn-cumulative-flow',
  styleUrl: './cumulative-flow.scss',
  templateUrl: './cumulative-flow.html',
})
export class CumulativeFlow {
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());

  readonly points = input.required<readonly CumulativeFlowPoint[]>();
  readonly testid = input.required<string>();

  /** "Start", "Sprint N" or "Sprint N (in progress)", with the release when there are several. */
  protected readonly categories = computed(() => {
    this.translation();
    const points = this.points();
    const releases = new Set(points.map((point) => point.releaseId)).size;
    return points.map((point) => {
      const sprint = this.transloco.translate('planning.sprints.title', {
        index: point.sprintNumber,
      });
      const label =
        point.kind === 'START'
          ? this.transloco.translate('reports.cumulativeFlow.start')
          : point.kind === 'LIVE'
            ? this.transloco.translate('reports.cumulativeFlow.live', { sprint })
            : sprint;
      return releases > 1 ? `${label} (${point.releaseName})` : label;
    });
  });

  protected readonly shortCategories = computed(() => {
    this.translation();
    return this.points().map((point) =>
      point.kind === 'START'
        ? this.transloco.translate('reports.cumulativeFlow.start')
        : this.transloco.translate(
            point.kind === 'LIVE' ? 'reports.shortInProgress' : 'reports.shortSprint',
            { index: point.sprintNumber },
          ),
    );
  });

  protected readonly series = computed<ChartSeries[]>(() => {
    this.translation();
    return STATES.map(({ state, field }) => ({
      id: field,
      label: this.transloco.translate(`backlog.state.${state}`),
      color: `var(--kn-state-${state})`,
      values: this.points().map((point) => point[field]),
    }));
  });
}
