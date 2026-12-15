// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserActivity } from '../../model/activity';
import { ActivityFeedApi, groupByProject } from './activity-feed-api';
import { userActivity } from './testing';

describe('ActivityFeedApi', () => {
  let api: ActivityFeedApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ActivityFeedApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the recent activities', () => {
    let result: UserActivity[] = [];
    api.list().subscribe((value) => (result = value));
    const req = http.expectOne('/api/v1/me/activities');
    expect(req.request.method).toBe('GET');
    req.flush([userActivity()]);
    expect(result).toHaveLength(1);
  });

  it('reads the unread count', () => {
    let result = -1;
    api.unreadCount().subscribe((value) => (result = value));
    http.expectOne('/api/v1/me/activities/unread-count').flush({ count: 3 });
    expect(result).toBe(3);
  });

  it('marks the activities as read', () => {
    api.markRead().subscribe();
    const req = http.expectOne('/api/v1/me/activities/read');
    expect(req.request.method).toBe('POST');
    req.flush(null);
  });
});

describe('groupByProject', () => {
  it('keeps the feed order and lists each project once, in the order of its newest activity', () => {
    const groups = groupByProject([
      userActivity({ id: 3, projectId: 5 }),
      userActivity({ id: 2, projectId: 6, projectName: 'Other' }),
      userActivity({ id: 1, projectId: 5 }),
    ]);
    expect(groups.map((group) => group.projectName)).toEqual(['Kanop', 'Other']);
    expect(groups[0].activities.map((activity) => activity.id)).toEqual([3, 1]);
  });

  it('gives no group for an empty feed', () => {
    expect(groupByProject([])).toEqual([]);
  });
});
