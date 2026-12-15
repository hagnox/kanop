// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuditAdminApi } from './audit-admin-api';

describe('AuditAdminApi', () => {
  let api: AuditAdminApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AuditAdminApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pages the events and only sends the filters that are set', () => {
    api
      .events(
        { from: '2027-04-01', to: null, actor: 'alice', action: 'SIGN_IN', outcome: null },
        1,
        20,
      )
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/admin/audit-events');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('from')).toBe('2027-04-01');
    expect(req.request.params.has('to')).toBe(false);
    expect(req.request.params.get('actor')).toBe('alice');
    expect(req.request.params.get('action')).toBe('SIGN_IN');
    expect(req.request.params.has('outcome')).toBe(false);
    expect(req.request.params.get('page')).toBe('1');
  });

  it('builds the export address relative to the base, with the filters that are set', () => {
    const url = api.exportUrl(
      { from: '2027-04-01', to: null, actor: 'alice smith', action: null, outcome: 'FAILURE' },
      'CSV',
    );
    expect(url).toBe(
      './api/v1/admin/audit-events/export?from=2027-04-01&actor=alice%20smith&outcome=FAILURE&format=CSV',
    );
  });
});
