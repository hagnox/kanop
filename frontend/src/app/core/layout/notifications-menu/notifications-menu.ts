// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiDropdown, TuiHint, TuiLoader } from '@taiga-ui/core';
import { TuiBadgeNotification, TuiBadgedContent } from '@taiga-ui/kit';
import { distinctUntilChanged, filter, map, merge } from 'rxjs';
import { ProjectActivities, UserActivity } from '../../../model/activity';
import { userName } from '../../../model/user';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { HintWhileClosed } from '../../../shared/hint-while-closed/hint-while-closed';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';
import { BacklogLink, backlogLink } from '../../backlog/backlog-link';
import { Events } from '../../events/events';
import { DateTimePipe } from '../../i18n/date-time-pipe';
import { ActivityFeedApi, groupByProject } from '../../notifications/activity-feed-api';

const MAX_BADGE = 99;

/**
 * Header bell (legacy `scrumOS/_header.gsp` notifications): unread count badge and a dropdown of
 * the recent story activities of the user's projects, grouped by project. Opening it marks them
 * read, as legacy does when it fetches the list.
 */
@Component({
  imports: [
    AppTheme,
    DateTimePipe,
    HintWhileClosed,
    RouterLink,
    TranslocoPipe,
    TuiBadgeNotification,
    TuiBadgedContent,
    TuiButton,
    TuiDropdown,
    TuiHint,
    TuiLoader,
    UserAvatar,
  ],
  selector: 'kn-notifications-menu',
  styleUrl: './notifications-menu.scss',
  templateUrl: './notifications-menu.html',
})
export class NotificationsMenu {
  private readonly api = inject(ActivityFeedApi);

  protected readonly open = signal(false);
  protected readonly unread = signal(0);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private readonly activities = signal<UserActivity[] | null>(null);

  protected readonly groups = computed<ProjectActivities[]>(() =>
    groupByProject(this.activities() ?? []),
  );
  protected readonly badge = computed(() =>
    this.unread() > MAX_BADGE ? `${MAX_BADGE}+` : String(this.unread()),
  );

  constructor() {
    // The count is refreshed on each page change and when the server announces new activities
    // (or that some were missed: `reset`).
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => event.urlAfterRedirects.split(/[?#]/)[0]),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refreshCount());
    const events = inject(Events);
    merge(events.onUser('activity.unread'), events.onReset())
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.refreshCount());
    this.refreshCount();
  }

  protected toggle(open: boolean): void {
    this.open.set(open);
    if (open) {
      this.load();
    }
  }

  protected close(): void {
    this.open.set(false);
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list().subscribe({
      next: (activities) => {
        this.activities.set(activities);
        this.loading.set(false);
        this.markRead();
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected storyLink(activity: UserActivity): BacklogLink {
    return backlogLink(activity.projectPkey, { story: activity.storyId });
  }

  protected posterName(activity: UserActivity): string {
    return activity.user ? userName(activity.user) : '';
  }

  private markRead(): void {
    this.api.markRead().subscribe({ next: () => this.unread.set(0), error: () => undefined });
  }

  private refreshCount(): void {
    this.api.unreadCount().subscribe({
      next: (count) => this.unread.set(count),
      error: () => undefined,
    });
  }
}
