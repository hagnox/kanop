// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SprintRequest } from '../../model/planning';
import { SprintApi } from './sprint-api';

const request: SprintRequest = {
  goal: 'Ship',
  startDate: '2026-01-01',
  endDate: '2026-01-14',
  deliveredVersion: '',
  retrospective: '',
  doneDefinition: '',
};

describe('SprintApi', () => {
  let api: SprintApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SprintApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists by release and by state', () => {
    api.listByRelease(5, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2/sprints').request.method).toBe('GET');
    api.list(5).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints').request.method).toBe('GET');
    api.listByState(5, 'IN_PROGRESS').subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/projects/5/sprints');
    expect(req.request.params.get('state')).toBe('IN_PROGRESS');
  });

  it('creates and generates sprints under a release', () => {
    api.create(5, 2, request).subscribe();
    const create = http.expectOne('/api/v1/projects/5/releases/2/sprints');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(request);
    api.generate(5, 2, 7).subscribe();
    const generate = http.expectOne('/api/v1/projects/5/releases/2/sprints/generate');
    expect(generate.request.body).toEqual({ durationDays: 7 });
  });

  it('gets, updates and deletes', () => {
    api.get(5, 9).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints/9').request.method).toBe('GET');
    api.update(5, 9, request).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints/9').request.method).toBe('PUT');
    api.delete(5, 9).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints/9').request.method).toBe('DELETE');
  });

  it('runs lifecycle transitions', () => {
    for (const action of ['activate', 'close', 'reopen'] as const) {
      api[action](5, 9).subscribe();
      expect(http.expectOne(`/api/v1/projects/5/sprints/9/${action}`).request.method).toBe('POST');
    }
  });

  it('auto plans a sprint with the planned velocity', () => {
    api.autoPlan(5, 9, 13).subscribe();
    const req = http.expectOne('/api/v1/projects/5/sprints/9/auto-plan');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ plannedVelocity: 13 });
  });

  it('unplans all the stories of a sprint', () => {
    api.unplanAll(5, 9).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints/9/unplan-all').request.method).toBe('POST');
  });
});
