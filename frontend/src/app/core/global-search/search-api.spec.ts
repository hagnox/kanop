// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SearchResults } from '../../model/search';
import { SearchApi } from './search-api';

describe('SearchApi', () => {
  let api: SearchApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SearchApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the query as the q parameter, encoded', () => {
    const empty = { items: [], more: false };
    const answer: SearchResults = { stories: empty, tasks: empty, features: empty, pages: empty };
    let result: SearchResults | null = null;
    api.search('#12 café').subscribe((results) => (result = results));
    const req = http.expectOne((request) => request.url === '/api/v1/search');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('#12 café');
    expect(req.request.urlWithParams).toBe('/api/v1/search?q=%2312%20caf%C3%A9');
    req.flush(answer);
    expect(result).toEqual(answer);
  });

  it('sends the project, type and page of the scope', () => {
    api.search('login', { projectId: 3, type: 'DOC_PAGE', page: 2 }).subscribe();
    const req = http.expectOne((request) => request.url === '/api/v1/search');
    expect(req.request.urlWithParams).toBe(
      '/api/v1/search?q=login&projectId=3&type=DOC_PAGE&page=2',
    );
    req.flush({});
  });
});
