// SPDX-License-Identifier: AGPL-3.0-only
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiDay, TuiDayRange } from '@taiga-ui/cdk';
import { TuiButton, TuiDropdown, TuiIcon, TuiTextfield } from '@taiga-ui/core';
import { TuiInputDateRange, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Subscription } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import {
  KANBAN_METRICS_TABS,
  KanbanMetricsTab,
  MAX_RANGE,
  kanbanSeries,
  rangeOf,
  rangePresets,
} from '../../../core/reports/kanban-metrics';
import { formatDay } from '../../../core/reports/report-chart';
import { ReportApi } from '../../../core/reports/report-api';
import { ProjectContext } from '../../../core/project/project-context';
import { KanbanMetrics } from '../../../model/report';
import { KanbanMetricsStories } from '../kanban-metrics-stories/kanban-metrics-stories';
import { ReportChart } from '../report-chart/report-chart';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';
import { ReportTabs } from '../../../shared/report-tabs/report-tabs';

/** Reports of a Kanban project: weekly throughput and cycle time over a date range kept in the URL. */
@Component({
  imports: [
    ReportTabs,
    PageHeader,
    PageToolbar,
    FormsModule,
    KanbanMetricsStories,
    LocalizedNumberPipe,
    PluralKeyPipe,
    ReportChart,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiDropdown,
    TuiIcon,
    TuiInputDateRange,
    TuiSkeleton,
    TuiTextfield,
  ],
  selector: 'kn-project-reports',
  styleUrl: './project-reports.scss',
  templateUrl: './project-reports.html',
})
export class ProjectReports {
  private readonly api = inject(ReportApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private subscription: Subscription | null = null;

  protected readonly context = inject(ProjectContext);
  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly from = computed(() => this.query().get('from'));
  protected readonly to = computed(() => this.query().get('to'));

  protected readonly tabs = KANBAN_METRICS_TABS;
  protected readonly tab = signal<KanbanMetricsTab>('throughput');
  protected readonly metrics = signal<KanbanMetrics | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly failureMessage = computed(() => {
    this.translation();
    return errorMessage(this.transloco, this.failureCode());
  });

  protected readonly today = TuiDay.currentLocal();
  protected readonly maxRange = MAX_RANGE;
  protected readonly range = computed(() => {
    const metrics = this.metrics();
    return metrics ? rangeOf(metrics) : null;
  });
  protected readonly presets = computed(() => {
    this.translation();
    return rangePresets(this.today, (weeks) =>
      this.transloco.translate('kanbanMetrics.lastWeeks', { weeks }),
    );
  });
  protected readonly categories = computed(() => {
    this.translation();
    const lang = this.transloco.getActiveLang();
    return (this.metrics()?.weeks ?? []).map((week) => formatDay(week.weekStart, lang));
  });
  protected readonly series = computed(() => {
    this.translation();
    const metrics = this.metrics();
    return metrics
      ? kanbanSeries(metrics, this.tab(), (key) =>
          this.transloco.translate(`kanbanMetrics.series.${key}`),
        )
      : [];
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const from = this.from();
      const to = this.to();
      if (projectId !== null) {
        untracked(() => this.load(projectId, from, to));
      }
    });
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs[index] ?? 'throughput');
  }

  /** A complete range goes to the URL, which reloads; a range being typed is ignored. */
  protected selectRange(range: TuiDayRange | null): void {
    const current = this.range();
    if (!range || (current && range.daySame(current))) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { from: range.from.toJSON(), to: range.to.toJSON() },
      queryParamsHandling: 'merge',
    });
  }

  protected retry(): void {
    const projectId = this.projectId();
    if (projectId !== null) {
      this.load(projectId, this.from(), this.to());
    }
  }

  private load(projectId: number, from: string | null, to: string | null): void {
    this.loading.set(true);
    this.failed.set(false);
    this.subscription?.unsubscribe();
    this.subscription = this.api
      .kanbanMetrics(projectId, from ?? undefined, to ?? undefined)
      .subscribe({
        next: (metrics) => {
          this.metrics.set(metrics);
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
