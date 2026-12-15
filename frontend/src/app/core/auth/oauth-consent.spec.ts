// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { OAuthConsentApi } from './oauth-consent';

describe('OAuthConsentApi', () => {
  let api: OAuthConsentApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OAuthConsentApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the details of the consent', async () => {
    const details = firstValueFrom(api.details('kanop-mcp', 'openid kanop.mcp'));
    const request = http.expectOne((r) => r.url === '/api/v1/oauth/consent');
    expect(request.request.params.get('client_id')).toBe('kanop-mcp');
    expect(request.request.params.get('scope')).toBe('openid kanop.mcp');
    request.flush({
      clientId: 'kanop-mcp',
      clientName: 'kanop-mcp',
      scopes: [],
      approvedScopes: [],
    });

    expect((await details).clientName).toBe('kanop-mcp');
  });

  it('posts the answer as a form asking for JSON, and emits the redirect URI', async () => {
    const answer = firstValueFrom(api.answer('kanop-mcp', 'state', ['kanop.mcp']));
    const request = http.expectOne('/oauth2/authorize');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Accept')).toBe('application/json');
    expect(request.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(request.request.body).toBe('client_id=kanop-mcp&state=state&scope=kanop.mcp');
    request.flush({ redirectUri: 'http://127.0.0.1:1/cb?code=c' });

    expect(await answer).toBe('http://127.0.0.1:1/cb?code=c');
  });
});
