// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { task } from '../backlog/testing';
import { TaskApi } from './task-api';

describe('TaskApi', () => {
  let api: TaskApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5';
  const request = {
    name: 'T',
    description: '',
    notes: '',
    estimation: 3,
    color: '#facc15',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(TaskApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectCall = (method: string, url: string, body?: unknown) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(task());
  };

  it('lists the tasks of a sprint and of a story', () => {
    api.listBySprint(5, 21).subscribe();
    expectCall('GET', `${base}/sprints/21/tasks`);
    api.listByStory(5, 10).subscribe();
    expectCall('GET', `${base}/stories/10/tasks`);
    api.get(5, 100).subscribe();
    expectCall('GET', `${base}/tasks/100`);
  });

  it('creates story tasks and typed sprint tasks', () => {
    api.createForStory(5, 10, request).subscribe();
    expectCall('POST', `${base}/stories/10/tasks`, request);
    api.createForSprint(5, 21, { ...request, type: 'URGENT' }).subscribe();
    expectCall('POST', `${base}/sprints/21/tasks`, { ...request, type: 'URGENT' });
  });

  it('updates and deletes a task', () => {
    api.update(5, 100, request).subscribe();
    expectCall('PUT', `${base}/tasks/100`, request);
    api.delete(5, 100).subscribe();
    expectCall('DELETE', `${base}/tasks/100`);
  });

  it('changes state with or without a rank', () => {
    api.setState(5, 100, 'IN_PROGRESS', 2).subscribe();
    expectCall('PUT', `${base}/tasks/100/state`, { state: 'IN_PROGRESS', rank: 2 });
    api.setState(5, 100, 'DONE').subscribe();
    expectCall('PUT', `${base}/tasks/100/state`, { state: 'DONE' });
  });

  it('moves a task into a story row or a lane', () => {
    api.setState(5, 100, 'TODO', 1, 7, { storyId: 12 }).subscribe();
    expectCall('PUT', `${base}/tasks/100/state`, {
      state: 'TODO',
      rank: 1,
      columnId: 7,
      storyId: 12,
    });
    api.setState(5, 100, 'TODO', undefined, undefined, { type: 'URGENT' }).subscribe();
    expectCall('PUT', `${base}/tasks/100/state`, { state: 'TODO', type: 'URGENT' });
  });

  it('sets the estimation, take, release and blocked flag', () => {
    api.setEstimation(5, 100, 0).subscribe();
    expectCall('PUT', `${base}/tasks/100/estimation`, { estimation: 0 });
    api.take(5, 100).subscribe();
    expectCall('POST', `${base}/tasks/100/take`);
    api.release(5, 100).subscribe();
    expectCall('POST', `${base}/tasks/100/release`);
    api.setBlocked(5, 100, true).subscribe();
    expectCall('PUT', `${base}/tasks/100/blocked`, { blocked: true });
  });

  it('ranks a task and returns the bucket', () => {
    let result: unknown[] = [];
    api.rank(5, 100, 2).subscribe((tasks) => (result = tasks));
    const req = http.expectOne(`${base}/tasks/100/rank`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ rank: 2 });
    req.flush([task(), task({ id: 101 })]);
    expect(result).toHaveLength(2);
  });
});
