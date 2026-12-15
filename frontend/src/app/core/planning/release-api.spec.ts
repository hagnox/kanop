// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ReleaseRequest } from '../../model/planning';
import { ReleaseApi } from './release-api';

const request: ReleaseRequest = {
  name: 'R1',
  vision: '',
  startDate: '2026-01-01',
  endDate: '2026-03-31',
};

describe('ReleaseApi', () => {
  let api: ReleaseApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ReleaseApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists and gets releases', () => {
    api.list(5).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases').request.method).toBe('GET');
    api.get(5, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2').request.method).toBe('GET');
  });

  it('creates, updates and deletes', () => {
    api.create(5, request).subscribe();
    const create = http.expectOne('/api/v1/projects/5/releases');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(request);
    api.update(5, 2, request).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2').request.method).toBe('PUT');
    api.delete(5, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2').request.method).toBe('DELETE');
  });

  it('runs lifecycle transitions', () => {
    for (const action of ['activate', 'close', 'reopen'] as const) {
      api[action](5, 2).subscribe();
      const req = http.expectOne(`/api/v1/projects/5/releases/2/${action}`);
      expect(req.request.method).toBe('POST');
    }
  });

  it('auto plans and unplans a whole release', () => {
    api.autoPlan(5, 2, 12).subscribe();
    const plan = http.expectOne('/api/v1/projects/5/releases/2/auto-plan');
    expect(plan.request.method).toBe('POST');
    expect(plan.request.body).toEqual({ plannedVelocity: 12 });
    api.unplanAll(5, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2/unplan-all').request.method).toBe('POST');
  });
});
