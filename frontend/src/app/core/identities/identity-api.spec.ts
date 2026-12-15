// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IdentityApi } from './identity-api';

describe('IdentityApi', () => {
  let api: IdentityApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(IdentityApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the identities', () => {
    api.list().subscribe((list) => expect(list).toHaveLength(1));
    const req = http.expectOne('/api/v1/me/identities');
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, provider: 'corp', issuer: 'i', subjectHint: 'a***', linkedAt: 'x' }]);
  });

  it('requests a link url for an encoded registration id', () => {
    api.link('my corp').subscribe((r) => expect(r.loginUrl).toBe('/go'));
    const req = http.expectOne('/api/v1/me/identities/link/my%20corp');
    expect(req.request.method).toBe('POST');
    req.flush({ loginUrl: '/go' });
  });

  it('unlinks an identity', () => {
    api.unlink(4).subscribe();
    const req = http.expectOne('/api/v1/me/identities/4');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
