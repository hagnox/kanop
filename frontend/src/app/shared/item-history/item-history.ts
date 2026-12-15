// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiSkeleton } from '@taiga-ui/kit';
import { ActivityApi } from '../../core/comments/activity-api';
import { onProjectEvents } from '../../core/events/live-events';
import { applyChange } from '../../core/events/live-order';
import { RESET_EVENT } from '../../core/events/wire';
import { DateTimePipe } from '../../core/i18n/date-time-pipe';
import { Activity } from '../../model/activity';
import { CommentTarget } from '../../model/comment';
import { KanopEvent } from '../../model/event';
import { userName } from '../../model/user';
import { UserAvatar } from '../user-avatar/user-avatar';

function newestFirst(a: Activity, b: Activity): number {
  return b.id - a.id;
}

/** History tab of the details panel: who changed what, newest first (legacy Activities). */
@Component({
  imports: [DateTimePipe, TranslocoPipe, TuiSkeleton, UserAvatar],
  selector: 'kn-item-history',
  templateUrl: './item-history.html',
  styleUrl: './item-history.scss',
})
export class ItemHistory {
  private readonly api = inject(ActivityApi);

  readonly projectId = input.required<number>();
  readonly target = input.required<CommentTarget>();

  protected readonly activities = signal<Activity[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const target = this.target();
      untracked(() => this.load(projectId, target));
    });
    onProjectEvents(this.projectId, 'activity', (event, projectId) =>
      this.receive(event, projectId),
    );
  }

  /** New entries of this item's history, whoever made the change. */
  private receive(event: KanopEvent, projectId: number): void {
    const target = this.target();
    if (event.type === RESET_EVENT) {
      this.load(projectId, target);
      return;
    }
    this.activities.update((activities) =>
      applyChange(activities, event, {
        belongs: (activity) =>
          activity.targetType === target.type && activity.targetId === target.id,
        order: newestFirst,
      }),
    );
  }

  protected author(activity: Activity): string {
    return activity.user ? userName(activity.user) : '';
  }

  /** State values are translated; other fields show the stored text. */
  protected valueKey(activity: Activity, value: string | null): string | null {
    if (value === null || activity.code !== 'STATE') {
      return null;
    }
    return this.target().type === 'TASK' ? `board.state.${value}` : `backlog.state.${value}`;
  }

  private load(projectId: number, target: CommentTarget): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(projectId, target).subscribe({
      next: (activities) => {
        this.activities.set(activities);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }
}
