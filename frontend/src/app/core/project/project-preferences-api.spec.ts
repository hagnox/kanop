// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectPreferencesApi } from './project-preferences-api';

describe('ProjectPreferencesApi', () => {
  let api: ProjectPreferencesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectPreferencesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads and partially updates the preferences of a project', () => {
    api.get(5).subscribe();
    const get = http.expectOne('/api/v1/projects/5/preferences');
    expect(get.request.method).toBe('GET');
    get.flush({});
    api.update(5, { urgentTaskLimit: 2 }).subscribe();
    const put = http.expectOne('/api/v1/projects/5/preferences');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ urgentTaskLimit: 2 });
    put.flush({});
  });
});
