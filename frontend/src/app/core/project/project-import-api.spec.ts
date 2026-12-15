// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectImportApi } from './project-import-api';

describe('ProjectImportApi', () => {
  let api: ProjectImportApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectImportApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uploads any export as the raw body, typed as plain bytes', () => {
    for (const file of [
      new File(['zip'], 'kan.zip', { type: 'application/zip' }),
      new File(['<export/>'], 'ice.xml', { type: 'application/xml' }),
      new File(['?'], 'export', { type: 'multipart/form-data' }),
    ]) {
      api.upload(file).subscribe();
      const req = http.expectOne('/api/v1/project-imports');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBe(file);
      expect(req.request.headers.get('Content-Type')).toBe('application/octet-stream');
      req.flush({});
    }
  });

  it('creates and cancels an import by its id', () => {
    api.create('abc', { pkey: 'KAN2', name: 'Copy', users: [] }).subscribe();
    const create = http.expectOne('/api/v1/project-imports/abc');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ pkey: 'KAN2', name: 'Copy', users: [] });
    create.flush({});
    api.cancel('abc').subscribe();
    expect(http.expectOne('/api/v1/project-imports/abc').request.method).toBe('DELETE');
  });
});
