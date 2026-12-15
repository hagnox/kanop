// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FeatureRequest } from '../../model/backlog';
import { FeatureApi } from './feature-api';

const request: FeatureRequest = {
  name: 'Auth',
  description: '',
  notes: '',
  color: '#3b82f6',
  businessValue: null,
  type: 'FUNCTIONAL',
  releaseId: null,
};

describe('FeatureApi', () => {
  let api: FeatureApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(FeatureApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists and reads features', () => {
    api.list(5).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features').request.method).toBe('GET');
    api.get(5, 3).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features/3').request.method).toBe('GET');
  });

  it('creates, updates and deletes', () => {
    api.create(5, request).subscribe();
    const create = http.expectOne('/api/v1/projects/5/features');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(request);
    api.update(5, 3, request).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features/3').request.method).toBe('PUT');
    api.delete(5, 3).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features/3').request.method).toBe('DELETE');
  });

  it('ranks, marks done and reopens', () => {
    api.rank(5, 3, 2).subscribe();
    const rank = http.expectOne('/api/v1/projects/5/features/3/rank');
    expect(rank.request.method).toBe('PUT');
    expect(rank.request.body).toEqual({ rank: 2 });
    api.done(5, 3).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features/3/done').request.method).toBe('POST');
    api.reopen(5, 3).subscribe();
    expect(http.expectOne('/api/v1/projects/5/features/3/reopen').request.method).toBe('POST');
  });
});
