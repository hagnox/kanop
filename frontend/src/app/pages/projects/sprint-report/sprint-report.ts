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
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Subscription } from 'rxjs';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { apiError, errorMessage } from '../../../core/api-error';
import { ChartSeries, formatDay, hasValues } from '../../../core/reports/report-chart';
import { ReportApi } from '../../../core/reports/report-api';
import { SprintReport as SprintReportData } from '../../../model/report';
import { ReportChart } from '../report-chart/report-chart';
import { ReportTabs } from '../../../shared/report-tabs/report-tabs';

export const SPRINT_REPORT_TABS = ['remaining', 'tasks', 'points'] as const;
export type SprintReportTab = (typeof SPRINT_REPORT_TABS)[number];
@Component({
  imports: [
    ReportTabs,
    LocalizedNumberPipe,
    ReportChart,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-sprint-report',
  styleUrl: './sprint-report.scss',
  templateUrl: './sprint-report.html',
})
export class SprintReport {
  private readonly api = inject(ReportApi);
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private subscription: Subscription | null = null;

  readonly projectId = input.required<number>();
  readonly sprintId = input.required<number>();
  readonly name = input('');
  /** Any change reloads the report silently (the board passes its latest data). */
  readonly refresh = input<unknown>(null);

  protected readonly tabs = SPRINT_REPORT_TABS;
  protected readonly placeholders = [1, 2, 3];
  protected readonly report = signal<SprintReportData | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly tab = signal<SprintReportTab>('remaining');
  protected readonly failureMessage = computed(() => {
    this.translation();
    return errorMessage(this.transloco, this.failureCode());
  });

  protected readonly baseline = computed(() => {
    const baseline = this.report()?.baseline ?? null;
    return baseline !== null && baseline > 0 ? baseline : null;
  });
  protected readonly categories = computed(() => {
    const lang = this.lang();
    return (this.report()?.days ?? []).map((day) => formatDay(day.date, lang));
  });
  protected readonly series = computed<ChartSeries[]>(() => {
    this.translation();
    const days = this.report()?.days ?? [];
    const label = (key: string) => this.transloco.translate(`reports.series.${key}`);
    switch (this.tab()) {
      case 'tasks':
        return [
          { id: 'total', label: label('total'), values: days.map((day) => day.tasks) },
          { id: 'done', label: label('done'), values: days.map((day) => day.doneTasks) },
        ];
      case 'points':
        return [
          { id: 'total', label: label('total'), values: days.map((day) => day.points) },
          { id: 'done', label: label('done'), values: days.map((day) => day.donePoints) },
        ];
      default: {
        const remaining: ChartSeries = {
          id: 'remaining',
          label: label('remaining'),
          values: days.map((day) => day.remaining),
        };
        if (this.baseline() === null) {
          return [remaining];
        }
        return [
          remaining,
          {
            id: 'ideal',
            label: label('ideal'),
            values: days.map((day) => day.ideal),
            dashed: true,
          },
        ];
      }
    }
  });
  protected readonly recorded = computed(() =>
    hasValues(this.series().filter((item) => item.id !== 'ideal')),
  );
  protected readonly axisKey = computed(() => {
    switch (this.tab()) {
      case 'tasks':
        return 'reports.axis.tasks';
      case 'points':
        return 'reports.axis.points';
      default:
        return 'reports.axis.hours';
    }
  });
  protected readonly unit = computed(() => (this.tab() === 'remaining' ? 'h' : ''));

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const sprintId = this.sprintId();
      this.refresh();
      untracked(() => this.load(projectId, sprintId, this.report()?.sprintId !== sprintId));
    });
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs[index] ?? 'remaining');
  }

  protected retry(): void {
    this.load(this.projectId(), this.sprintId(), true);
  }

  private load(projectId: number, sprintId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
      this.report.set(null);
    }
    this.failed.set(false);
    this.subscription?.unsubscribe();
    this.subscription = this.api.sprint(projectId, sprintId).subscribe({
      next: (report) => {
        this.report.set(report);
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
