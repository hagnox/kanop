// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PortfolioRequest } from '../../model/portfolio';
import { PortfolioApi } from './portfolio-api';

describe('PortfolioApi', () => {
  let api: PortfolioApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PortfolioApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates, reads, updates and deletes portfolios', () => {
    const request: PortfolioRequest = {
      fkey: 'PF',
      name: 'Hospitals',
      description: null,
      framework: 'DEFAULT',
      projectIds: [3],
    };

    api.list().subscribe();
    expect(http.expectOne('/api/v1/portfolios').request.method).toBe('GET');

    api.create(request).subscribe();
    const create = http.expectOne('/api/v1/portfolios');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(request);

    api.get(7).subscribe();
    expect(http.expectOne('/api/v1/portfolios/7').request.method).toBe('GET');

    api.update(7, request).subscribe();
    const update = http.expectOne('/api/v1/portfolios/7');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(request);

    api.delete(7).subscribe();
    expect(http.expectOne('/api/v1/portfolios/7').request.method).toBe('DELETE');
  });
});
