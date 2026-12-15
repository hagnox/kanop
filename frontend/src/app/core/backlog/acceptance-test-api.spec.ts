// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AcceptanceTestApi } from './acceptance-test-api';

const base = '/api/v1/projects/5/stories/10/acceptance-tests';

describe('AcceptanceTestApi', () => {
  let api: AcceptanceTestApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AcceptanceTestApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists and creates under the story', () => {
    api.list(5, 10).subscribe();
    expect(http.expectOne(base).request.method).toBe('GET');
    api.create(5, 10, { name: 'T', description: '' }).subscribe();
    const create = http.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'T', description: '' });
  });

  it('updates and deletes', () => {
    api.update(5, 10, 7, { name: 'T2', description: 'd' }).subscribe();
    expect(http.expectOne(`${base}/7`).request.method).toBe('PUT');
    api.delete(5, 10, 7).subscribe();
    expect(http.expectOne(`${base}/7`).request.method).toBe('DELETE');
  });

  it('changes state and rank', () => {
    api.setState(5, 10, 7, 'FAILED').subscribe();
    const state = http.expectOne(`${base}/7/state`);
    expect(state.request.method).toBe('PUT');
    expect(state.request.body).toEqual({ state: 'FAILED' });
    api.rank(5, 10, 7, 2).subscribe();
    expect(http.expectOne(`${base}/7/rank`).request.body).toEqual({ rank: 2 });
  });
});
