// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminUsersApi } from './admin-users-api';

const BASE = '/api/v1/admin/users';

describe('AdminUsersApi', () => {
  let api: AdminUsersApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AdminUsersApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pages users with the query and the state', () => {
    api.list({ query: 'ali', state: 'DISABLED' }, 1, 20).subscribe();
    const req = http.expectOne((r) => r.url === BASE);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('query')).toBe('ali');
    expect(req.request.params.get('state')).toBe('DISABLED');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('20');
  });

  it('leaves the query out when there is none', () => {
    api.list({ query: null, state: 'ALL' }, 0, 20).subscribe();
    const req = http.expectOne((r) => r.url === BASE);
    expect(req.request.params.has('query')).toBe(false);
    expect(req.request.params.get('state')).toBe('ALL');
  });

  it('creates and updates a user', () => {
    const fields = { username: 'alice', email: 'a@x.io', firstName: 'Alice', lastName: 'Doe' };
    api.create({ ...fields, password: 'long-enough-pw' }).subscribe();
    const create = http.expectOne(BASE);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ ...fields, password: 'long-enough-pw' });
    api.update(7, fields).subscribe();
    const update = http.expectOne(`${BASE}/7`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(fields);
  });

  it('sets the enabled flag and the password', () => {
    api.setEnabled(7, false).subscribe();
    const enabled = http.expectOne(`${BASE}/7/enabled`);
    expect(enabled.request.method).toBe('PUT');
    expect(enabled.request.body).toEqual({ enabled: false });
    api.setPassword(7, 'long-enough-pw').subscribe();
    const password = http.expectOne(`${BASE}/7/password`);
    expect(password.request.method).toBe('PUT');
    expect(password.request.body).toEqual({ password: 'long-enough-pw' });
  });

  it('grants and revokes the administrator right', () => {
    api.setAdmin(7, true).subscribe();
    const grant = http.expectOne(`${BASE}/7/admin`);
    expect(grant.request.method).toBe('PUT');
    expect(grant.request.body).toEqual({ admin: true });
    api.setAdmin(7, false).subscribe();
    expect(http.expectOne(`${BASE}/7/admin`).request.body).toEqual({ admin: false });
  });

  it('activates a pending account', () => {
    api.activate(7).subscribe();
    const activation = http.expectOne(`${BASE}/7/activation`);
    expect(activation.request.method).toBe('POST');
    expect(activation.request.body).toBeNull();
  });
});
