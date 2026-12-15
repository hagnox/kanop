// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ScriptingAdminApi } from './scripting-admin-api';

describe('ScriptingAdminApi', () => {
  let api: ScriptingAdminApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ScriptingAdminApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the status and reloads with a POST', () => {
    api.status().subscribe();
    expect(http.expectOne('/api/v1/admin/scripting/status').request.method).toBe('GET');
    api.reload().subscribe();
    expect(http.expectOne('/api/v1/admin/scripting/reload').request.method).toBe('POST');
  });

  it('pages runs and only sends the filters that are set', () => {
    api.runs({ kind: 'HOOK', status: null }, 2, 20).subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/admin/scripting/runs');
    expect(req.request.params.get('kind')).toBe('HOOK');
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('20');
  });

  it('pages jobs and retries one', () => {
    api.jobs('DEAD', 0, 20).subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/admin/scripting/jobs');
    expect(req.request.params.get('status')).toBe('DEAD');
    api.retryJob(7).subscribe();
    expect(http.expectOne('/api/v1/admin/scripting/jobs/7/retry').request.method).toBe('POST');
  });

  it('runs schedules and mappings by encoded name', () => {
    api.runSchedule('nightly sync').subscribe();
    http.expectOne('/api/v1/admin/scripting/schedules/nightly%20sync/run');
    api.dryRunMapping('ldap').subscribe();
    http.expectOne('/api/v1/admin/scripting/mappings/ldap/dry-run');
    api.applyMapping('ldap').subscribe();
    expect(http.expectOne('/api/v1/admin/scripting/mappings/ldap/run').request.method).toBe('POST');
  });
});
