// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StoryRequest } from '../../model/backlog';
import { StoryApi } from './story-api';

const request: StoryRequest = {
  name: 'Login',
  description: '',
  notes: '',
  type: 'USER_STORY',
  featureId: null,
  dependsOnId: null,
  businessValue: 0,
  origin: null,
  affectVersion: null,
};

describe('StoryApi', () => {
  let api: StoryApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(StoryApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a bucket with only the defined filters', () => {
    api.list(5, { bucket: 'SANDBOX', featureId: 2 }).subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/projects/5/stories');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('bucket')).toBe('SANDBOX');
    expect(req.request.params.get('featureId')).toBe('2');
    expect(req.request.params.has('state')).toBe(false);
    req.flush([]);
  });

  it('creates, updates and deletes', () => {
    api.create(5, request).subscribe();
    const create = http.expectOne('/api/v1/projects/5/stories');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(request);
    create.flush({});

    api.update(5, 10, request).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10').request.method).toBe('PUT');

    api.delete(5, 10).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10').request.method).toBe('DELETE');
    api.get(5, 10).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10').request.method).toBe('GET');
  });

  it('runs workflow transitions', () => {
    api.accept(5, 10).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10/accept').request.method).toBe('POST');
    api.returnToSandbox(5, 10).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10/return-to-sandbox').request.method).toBe(
      'POST',
    );
    api.estimate(5, 10, 8).subscribe();
    const estimate = http.expectOne('/api/v1/projects/5/stories/10/estimate');
    expect(estimate.request.method).toBe('PUT');
    expect(estimate.request.body).toEqual({ effort: 8 });
    api.estimate(5, 10, null).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10/estimate').request.body).toEqual({
      effort: null,
    });
  });

  it('sets the rank', () => {
    api.rank(5, 10, 3).subscribe();
    const req = http.expectOne('/api/v1/projects/5/stories/10/rank');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ rank: 3 });
  });

  it('plans with and without a rank, unplans, marks done and undone', () => {
    api.plan(5, 10, 3, 2).subscribe();
    const plan = http.expectOne('/api/v1/projects/5/stories/10/plan');
    expect(plan.request.method).toBe('POST');
    expect(plan.request.body).toEqual({ sprintId: 3, rank: 2 });
    api.plan(5, 10, 3).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10/plan').request.body).toEqual({
      sprintId: 3,
    });
    for (const action of ['unplan', 'done', 'undone'] as const) {
      api[action](5, 10).subscribe();
      expect(http.expectOne(`/api/v1/projects/5/stories/10/${action}`).request.method).toBe('POST');
    }
  });
});
