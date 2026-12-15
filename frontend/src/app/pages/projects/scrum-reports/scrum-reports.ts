// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Subscription, forkJoin } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { ProjectContext } from '../../../core/project/project-context';
import { ChartSeries } from '../../../core/reports/report-chart';
import { ReportApi } from '../../../core/reports/report-api';
import {
  CumulativeFlow as CumulativeFlowData,
  ParkingLot as ParkingLotData,
  ProjectVelocity,
} from '../../../model/report';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { CumulativeFlow } from '../cumulative-flow/cumulative-flow';
import { ParkingLot } from '../parking-lot/parking-lot';
import { ReportChart } from '../report-chart/report-chart';
import { ReportTabs } from '../../../shared/report-tabs/report-tabs';

export const SCRUM_REPORT_TABS = ['velocity', 'cumulativeFlow', 'parkingLot'] as const;
export type ScrumReportTab = (typeof SCRUM_REPORT_TABS)[number];

/**
 * Reports of a Scrum project across its releases: velocity of the closed sprints, cumulative flow
 * and parking lot.
 */
@Component({
  imports: [
    ReportTabs,
    CumulativeFlow,
    PageHeader,
    PageToolbar,
    ParkingLot,
    ReportChart,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-scrum-reports',
  styleUrl: './scrum-reports.scss',
  templateUrl: './scrum-reports.html',
})
export class ScrumReports {
  private readonly api = inject(ReportApi);
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private subscription: Subscription | null = null;

  protected readonly context = inject(ProjectContext);
  protected readonly projectId = computed(() => this.context.project()?.id ?? null);

  protected readonly tabs = SCRUM_REPORT_TABS;
  protected readonly tab = signal<ScrumReportTab>('velocity');
  protected readonly velocity = signal<ProjectVelocity | null>(null);
  protected readonly parkingLot = signal<ParkingLotData | null>(null);
  protected readonly cumulativeFlow = signal<CumulativeFlowData | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly failureMessage = computed(() => {
    this.translation();
    return errorMessage(this.transloco, this.failureCode());
  });

  /** "Sprint N", with the release name when the sprints span several releases. */
  protected readonly categories = computed(() => {
    this.translation();
    const sprints = this.velocity()?.sprints ?? [];
    const releases = new Set(sprints.map((sprint) => sprint.releaseId)).size;
    return sprints.map((sprint) => {
      const title = this.transloco.translate('planning.sprints.title', { index: sprint.number });
      return releases > 1 ? `${title} (${sprint.releaseName})` : title;
    });
  });
  protected readonly shortCategories = computed(() => {
    this.translation();
    return (this.velocity()?.sprints ?? []).map((sprint) =>
      this.transloco.translate('reports.shortSprint', { index: sprint.number }),
    );
  });
  protected readonly series = computed<ChartSeries[]>(() => {
    this.translation();
    const sprints = this.velocity()?.sprints ?? [];
    const label = (key: string) => this.transloco.translate(`reports.series.${key}`);
    return [
      { id: 'capacity', label: label('capacity'), values: sprints.map((s) => s.capacity) },
      { id: 'velocity', label: label('velocity'), values: sprints.map((s) => s.velocity) },
    ];
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      if (projectId !== null) {
        untracked(() => this.load(projectId));
      }
    });
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs[index] ?? 'velocity');
  }

  protected retry(): void {
    const projectId = this.projectId();
    if (projectId !== null) {
      this.load(projectId);
    }
  }

  private load(projectId: number): void {
    this.loading.set(true);
    this.failed.set(false);
    this.subscription?.unsubscribe();
    this.subscription = forkJoin({
      velocity: this.api.projectVelocity(projectId),
      parkingLot: this.api.parkingLot(projectId),
      cumulativeFlow: this.api.cumulativeFlow(projectId),
    }).subscribe({
      next: ({ velocity, parkingLot, cumulativeFlow }) => {
        this.velocity.set(velocity);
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
