// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IssueImportApi } from './issue-import-api';

describe('IssueImportApi', () => {
  let api: IssueImportApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/scm/repositories/7/issues';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(IssueImportApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a page of issues with the state, the page size and the label when given', () => {
    api.list(5, 7, { state: 'OPEN', label: null, page: 1 }).subscribe();
    const plain = http.expectOne((req) => req.url === base);
    expect(plain.request.method).toBe('GET');
    expect(plain.request.params.toString()).toBe('state=OPEN&page=1&perPage=20');
    plain.flush({ items: [], page: 1, perPage: 20, hasMore: false });

    api.list(5, 7, { state: 'ALL', label: 'good first issue', page: 3 }).subscribe();
    const labelled = http.expectOne((req) => req.url === base);
    expect(labelled.request.params.get('label')).toBe('good first issue');
    expect(labelled.request.params.get('page')).toBe('3');
    labelled.flush({ items: [], page: 3, perPage: 20, hasMore: false });
  });

  it('imports the chosen numbers', () => {
    api.import(5, 7, [12, 13]).subscribe();
    const req = http.expectOne(`${base}/import`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ numbers: [12, 13] });
    req.flush([]);
  });
});
