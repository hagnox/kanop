// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';
import { Release, Sprint } from '../../../model/planning';

const DAY = 86_400_000;

interface Span {
  left: number;
  width: number;
}

export interface TimelineRelease extends Span {
  release: Release;
  sprints: (Span & { sprint: Sprint; number: number })[];
}

/** Position of a date range on the timeline, in percent of its width. */
export function span(start: string, end: string, from: number, total: number): Span {
  const left = ((Date.parse(start) - from) / total) * 100;
  const right = ((Date.parse(end) + DAY - from) / total) * 100;
  return { left, width: Math.max(right - left, 0.5) };
}

/**
 * Legacy planning timeline (d3 in legacy): releases as bands, their sprints as numbered blocks
 * colored by state, month ticks and a today line. Clicking a release selects it.
 */
@Component({
  imports: [TranslocoPipe, TuiHint],
  selector: 'kn-planning-timeline',
  templateUrl: './planning-timeline.html',
  styleUrl: './planning-timeline.scss',
})
export class PlanningTimeline {
  private readonly transloco = inject(TranslocoService);

  readonly releases = input.required<Release[]>();
  readonly sprints = input.required<Sprint[]>();
  readonly selectedId = input<number | null>(null);
  /** Injected for tests; the timeline marks this instant as today. */
  readonly now = input(Date.now());
  readonly select = output<Release>();

  private readonly range = computed(() => {
    const releases = this.releases();
    if (releases.length === 0) {
      return null;
    }
    const from = Math.min(...releases.map((release) => Date.parse(release.startDate)));
    const to = Math.max(...releases.map((release) => Date.parse(release.endDate) + DAY));
    return { from, total: Math.max(to - from, DAY) };
  });

  protected readonly rows = computed<TimelineRelease[]>(() => {
    const range = this.range();
    if (!range) {
      return [];
    }
    return [...this.releases()]
      .sort((a, b) => a.orderNumber - b.orderNumber)
      .map((release) => ({
        release,
        ...span(release.startDate, release.endDate, range.from, range.total),
        sprints: this.sprints()
          .filter((sprint) => sprint.releaseId === release.id)
          .sort((a, b) => a.orderNumber - b.orderNumber)
          .map((sprint) => ({
            sprint,
            number: sprint.number,
            ...span(sprint.startDate, sprint.endDate, range.from, range.total),
          })),
      }));
  });

  protected readonly months = computed(() => {
    const range = this.range();
    if (!range) {
      return [];
    }
    const months: { left: number; label: string }[] = [];
    const cursor = new Date(range.from);
    cursor.setUTCDate(1);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    const format = new Intl.DateTimeFormat(this.transloco.getActiveLang(), {
      month: 'short',
      timeZone: 'UTC',
    });
    while (cursor.getTime() < range.from + range.total) {
      months.push({
        left: ((cursor.getTime() - range.from) / range.total) * 100,
        label: format.format(cursor),
      });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return months;
  });

  protected readonly today = computed(() => {
    const range = this.range();
    if (!range) {
      return null;
    }
    const left = ((this.now() - range.from) / range.total) * 100;
    return left >= 0 && left <= 100 ? left : null;
  });

  protected sprintLabel(sprint: Sprint, number: number): string {
    return this.transloco.translate('planning.timeline.sprint', {
      number,
      start: sprint.startDate,
      end: sprint.endDate,
      state: this.transloco.translate(`planning.state.${sprint.state}`),
    });
  }
}
