// SPDX-License-Identifier: AGPL-3.0-only
import { TuiPoint } from '@taiga-ui/core';

export interface ChartSeries {
  id: string;
  label: string;
  values: readonly (number | null)[];
  dashed?: boolean;
  /** A colour of its own, such as a story state colour; otherwise the chart palette by position. */
  color?: string;
}

export const CHART_Y_INTERVALS = 4;

const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const MAX_X_LABELS = 8;

/**
 * Top of the Y axis: the smallest "round" value whose quarters are round too. Counts
 * (tasks) keep whole steps.
 */
export function chartMax(series: readonly ChartSeries[], integer = false): number {
  const values = series.flatMap((item) => item.values).filter((value) => value !== null);
  const max = Math.max(0, ...values);
  if (max <= 0) {
    return CHART_Y_INTERVALS;
  }
  const raw = max / CHART_Y_INTERVALS;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    NICE_STEPS.map((candidate) => candidate * magnitude).find(
      (candidate) => candidate >= raw && (!integer || Number.isInteger(candidate)),
    ) ?? 10 * magnitude;
  return Math.max(integer ? Math.ceil(step) : step, 1) * CHART_Y_INTERVALS;
}

export function chartYLabels(max: number, format: (value: number) => string): string[] {
  return Array.from({ length: CHART_Y_INTERVALS + 1 }, (_, index) =>
    format((max * index) / CHART_Y_INTERVALS),
  );
}

/** Spacing between labelled ticks, so that at most about eight labels fit on one line. */
export function tickStep(count: number): number {
  return count <= MAX_X_LABELS ? 1 : Math.ceil((count - 1) / (MAX_X_LABELS - 1));
}

/**
 * Taiga axes lay out N-1 equal labels and pin the last one to the right edge, which matches
 * line points at x = 0..N-1. Centered labels (bars) get one label per category.
 */
export function chartXLabels(categories: readonly string[], centered: boolean): string[] {
  if (centered) {
    return [...categories];
  }
  if (categories.length === 1) {
    return [categories[0] ?? '', ''];
  }
  const step = tickStep(categories.length);
  return categories.map((label, index) => (index % step === 0 ? label : ''));
}

export function toPoints(values: readonly (number | null)[]): TuiPoint[] {
  return values.flatMap((value, index): TuiPoint[] =>
    value === null ? [] : [[index, value] as const],
  );
}

export function hasValues(series: readonly ChartSeries[]): boolean {
  return series.some((item) => item.values.some((value) => value !== null));
}

export function formatDay(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(
    new Date(`${iso}T00:00:00`),
  );
}

export function sprintReportName(title: string, goal: string | null): string {
  return goal ? `${title} – ${goal}` : title;
}
