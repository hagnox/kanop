// SPDX-License-Identifier: AGPL-3.0-only
import { TuiDay, TuiDayRange } from '@taiga-ui/cdk';
import { TuiDayRangePeriod } from '@taiga-ui/kit';
import { KanbanMetrics } from '../../model/report';
import { ChartSeries } from './report-chart';

export const KANBAN_METRICS_TABS = ['throughput', 'cycleTime'] as const;
export type KanbanMetricsTab = (typeof KANBAN_METRICS_TABS)[number];

/** Range presets of the date field, in weeks ending with the current one (the server default is 12). */
export const RANGE_PRESET_WEEKS = [4, 12, 26, 52] as const;

/** The server refuses a range longer than a year; the field stops there too. */
export const MAX_RANGE = { year: 1 } as const;

/** Monday of the day's week, as the server groups the weeks. */
export function weekStart(day: TuiDay): TuiDay {
  return day.append({ day: -day.dayOfWeek() });
}

/** The `weeks` weeks (Monday to Sunday) that end with today's week, cut at today. */
export function lastWeeks(today: TuiDay, weeks: number): TuiDayRange {
  return new TuiDayRange(weekStart(today).append({ day: -7 * (weeks - 1) }), today);
}

export function rangePresets(today: TuiDay, label: (weeks: number) => string): TuiDayRangePeriod[] {
  return RANGE_PRESET_WEEKS.map(
    (weeks) => new TuiDayRangePeriod(lastWeeks(today, weeks), label(weeks)),
  );
}

export function rangeOf(metrics: KanbanMetrics): TuiDayRange {
  return new TuiDayRange(TuiDay.jsonParse(metrics.from), TuiDay.jsonParse(metrics.to));
}

/** Throughput as one bar per week; cycle time as the median line and the dashed 85th percentile. */
export function kanbanSeries(
  metrics: KanbanMetrics,
  tab: KanbanMetricsTab,
  label: (key: string) => string,
): ChartSeries[] {
  if (tab === 'throughput') {
    return [
      {
        id: 'throughput',
        label: label('throughput'),
        values: metrics.weeks.map((week) => week.throughput),
      },
    ];
  }
  return [
    {
      id: 'median',
      label: label('median'),
      values: metrics.weeks.map((week) => week.cycleTimeMedian),
    },
    {
      id: 'p85',
      label: label('p85'),
      values: metrics.weeks.map((week) => week.cycleTimeP85),
      dashed: true,
    },
  ];
}
