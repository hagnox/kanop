// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ProjectActivities, UserActivity } from '../../model/activity';

/**
 * Groups the newest-first feed by project, projects in the order of their newest activity
 * (legacy `notifications.panel.html` groups the same feed under each project name).
 */
export function groupByProject(activities: readonly UserActivity[]): ProjectActivities[] {
  const groups = new Map<number, ProjectActivities>();
  for (const activity of activities) {
    const group = groups.get(activity.projectId);
    if (group) {
      group.activities.push(activity);
    } else {
      groups.set(activity.projectId, {
        projectId: activity.projectId,
        projectPkey: activity.projectPkey,
        projectName: activity.projectName,
        activities: [activity],
      });
    }
  }
  return [...groups.values()];
}

/** Header notifications: recent story activities of the user's projects and their unread count. */
@Service()
export class ActivityFeedApi {
  private readonly http = inject(HttpClient);

  list(): Observable<UserActivity[]> {
    return this.http.get<UserActivity[]>('/api/v1/me/activities');
  }

  unreadCount(): Observable<number> {
    return this.http
      .get<{ count: number }>('/api/v1/me/activities/unread-count')
      .pipe(map((result) => result.count));
  }

  markRead(): Observable<void> {
    return this.http.post<void>('/api/v1/me/activities/read', null);
  }
}
