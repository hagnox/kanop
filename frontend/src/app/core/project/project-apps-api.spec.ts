// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectAppsApi } from './project-apps-api';

describe('ProjectAppsApi', () => {
  let api: ProjectAppsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectAppsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the apps of a project', () => {
    api.list(5).subscribe();
    const req = http.expectOne('/api/v1/projects/5/apps');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('enables and disables an app', () => {
    api.enable(5, 'forge-automation').subscribe();
    const enable = http.expectOne('/api/v1/projects/5/apps/forge-automation/enable');
    expect(enable.request.method).toBe('POST');
    enable.flush({});
    api.disable(5, 'forge-automation').subscribe();
    const disable = http.expectOne('/api/v1/projects/5/apps/forge-automation/disable');
    expect(disable.request.method).toBe('POST');
    disable.flush({});
  });
});
