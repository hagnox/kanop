// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ForgeAccountApi } from './forge-account-api';

describe('ForgeAccountApi', () => {
  let api: ForgeAccountApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ForgeAccountApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectCall = (method: string, url: string, body?: unknown) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(null);
  };

  it('manages the caller accounts', () => {
    api.mine().subscribe();
    expectCall('GET', '/api/v1/me/forge-accounts');
    api.link(3, 'octocat').subscribe();
    expectCall('PUT', '/api/v1/me/forge-accounts/3', { login: 'octocat' });
    api.unlink(3).subscribe();
    expectCall('DELETE', '/api/v1/me/forge-accounts/3');
  });

  it('manages the accounts of a connection', () => {
    const base = '/api/v1/projects/5/scm/connections/3/accounts';
    api.ofConnection(5, 3).subscribe();
    expectCall('GET', base);
    api.confirm(5, 3, 9).subscribe();
    expectCall('POST', `${base}/9/confirm`, null);
    api.remove(5, 3, 9).subscribe();
    expectCall('DELETE', `${base}/9`);
  });
});
