// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Subscription, forkJoin } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ChartSeries } from '../../../core/reports/report-chart';
import { ReportApi } from '../../../core/reports/report-api';
import {
  CumulativeFlow as CumulativeFlowData,
  ParkingLot as ParkingLotData,
  ReleaseReport as ReleaseReportData,
} from '../../../model/report';
import { CumulativeFlow } from '../cumulative-flow/cumulative-flow';
import { ParkingLot } from '../parking-lot/parking-lot';
import { ReportChart } from '../report-chart/report-chart';
import { ReportTabs } from '../../../shared/report-tabs/report-tabs';

export const RELEASE_REPORT_TABS = ['burnup', 'velocity', 'cumulativeFlow', 'parkingLot'] as const;
export type ReleaseReportTab = (typeof RELEASE_REPORT_TABS)[number];

@Component({
  imports: [
    ReportTabs,
    CumulativeFlow,
    ParkingLot,
    ReportChart,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-release-report',
  styleUrl: './release-report.scss',
  templateUrl: './release-report.html',
})
export class ReleaseReport {
  private readonly api = inject(ReportApi);
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private subscription: Subscription | null = null;

  readonly projectId = input.required<number>();
  readonly releaseId = input.required<number>();
  readonly name = input('');
  /** Any change reloads the report silently (the planning page passes its latest data). */
  readonly refresh = input<unknown>(null);

  protected readonly tabs = RELEASE_REPORT_TABS;
  protected readonly report = signal<ReleaseReportData | null>(null);
  protected readonly parkingLot = signal<ParkingLotData | null>(null);
  protected readonly cumulativeFlow = signal<CumulativeFlowData | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly tab = signal<ReleaseReportTab>('burnup');
  protected readonly failureMessage = computed(() => {
    this.translation();
    return errorMessage(this.transloco, this.failureCode());
  });

  protected readonly started = computed(() =>
    (this.report()?.sprints ?? []).some((sprint) => sprint.state !== 'WAIT'),
  );
  protected readonly categories = computed(() => {
    this.translation();
    const inProgress = this.transloco.translate('reports.inProgress');
    return (this.report()?.sprints ?? []).map((sprint) => {
      const title = this.transloco.translate('planning.sprints.title', {
        index: sprint.number,
      });
      return sprint.state === 'IN_PROGRESS' ? `${title} (${inProgress})` : title;
    });
  });
  protected readonly shortCategories = computed(() => {
    this.translation();
    return (this.report()?.sprints ?? []).map((sprint) =>
      this.transloco.translate(
        sprint.state === 'IN_PROGRESS' ? 'reports.shortInProgress' : 'reports.shortSprint',
        { index: sprint.number },
      ),
    );
  });
  protected readonly series = computed<ChartSeries[]>(() => {
    this.translation();
    const sprints = this.report()?.sprints ?? [];
    const label = (key: string) => this.transloco.translate(`reports.series.${key}`);
    if (this.tab() === 'velocity') {
      const running = (state: string) => state === 'IN_PROGRESS';
      const series: ChartSeries[] = [
        {
          id: 'capacity',
          label: label('capacity'),
          values: sprints.map((sprint) => sprint.capacity),
        },
        {
          id: 'velocity',
          label: label('velocity'),
          values: sprints.map((sprint) => (running(sprint.state) ? null : sprint.velocity)),
        },
      ];
      if (sprints.some((sprint) => running(sprint.state))) {
        series.push({
          id: 'current',
          label: `${label('velocity')} (${this.transloco.translate('reports.inProgress')})`,
          values: sprints.map((sprint) => (running(sprint.state) ? sprint.velocity : null)),
        });
      }
      return series;
    }
    return [
      { id: 'scope', label: label('scope'), values: sprints.map((sprint) => sprint.scopePoints) },
      {
        id: 'done',
        label: label('donePoints'),
        values: sprints.map((sprint) => sprint.donePointsCumulative),
      },
    ];
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const releaseId = this.releaseId();
      this.refresh();
      untracked(() => this.load(projectId, releaseId, this.report()?.releaseId !== releaseId));
    });
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs[index] ?? 'burnup');
  }

  protected retry(): void {
    this.load(this.projectId(), this.releaseId(), true);
  }

  private load(projectId: number, releaseId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
      this.report.set(null);
    }
    this.failed.set(false);
    this.subscription?.unsubscribe();
    this.subscription = forkJoin({
      report: this.api.release(projectId, releaseId),
      parkingLot: this.api.parkingLot(projectId, releaseId),
      cumulativeFlow: this.api.cumulativeFlow(projectId, releaseId),
    }).subscribe({
      next: ({ report, parkingLot, cumulativeFlow }) => {
        this.report.set(report);
        this.parkingLot.set(parkingLot);
        this.cumulativeFlow.set(cumulativeFlow);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failed.set(true);
        this.failureCode.set(apiError(error).code);
      },
    });
  }
}
