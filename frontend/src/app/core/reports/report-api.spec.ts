// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ReportApi } from './report-api';

describe('ReportApi', () => {
  let api: ReportApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ReportApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets the sprint report', () => {
    api.sprint(5, 21).subscribe();
    expect(http.expectOne('/api/v1/projects/5/sprints/21/report').request.method).toBe('GET');
  });

  it('gets the release report', () => {
    api.release(5, 2).subscribe();
    expect(http.expectOne('/api/v1/projects/5/releases/2/report').request.method).toBe('GET');
  });

  it('gets the Kanban metrics, with the range when given', () => {
    api.kanbanMetrics(5).subscribe();
    expect(http.expectOne('/api/v1/projects/5/kanban/metrics').request.method).toBe('GET');
    api.kanbanMetrics(5, '2030-01-07', '2030-01-20').subscribe();
    http.expectOne('/api/v1/projects/5/kanban/metrics?from=2030-01-07&to=2030-01-20');
  });
});
