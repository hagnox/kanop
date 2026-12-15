// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccessToken, CreateTokenRequest, mcpClientConfig, tokenStatus } from '../../model/token';
import { TokenApi } from './token-api';

const token = (patch: Partial<AccessToken> = {}): AccessToken => ({
  id: 1,
  name: 'laptop',
  scopes: ['kanop.mcp'],
  createdAt: '2026-11-01T10:00:00Z',
  expiresAt: '2026-12-01T10:00:00Z',
  lastUsedAt: null,
  revoked: false,
  level: 'WRITE',
  projects: null,
  ...patch,
});

describe('TokenApi', () => {
  let api: TokenApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(TokenApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the tokens of the current user', () => {
    let result: AccessToken[] = [];
    api.list().subscribe((tokens) => (result = tokens));
    const req = http.expectOne('/api/v1/me/tokens');
    expect(req.request.method).toBe('GET');
    req.flush([token()]);
    expect(result).toEqual([token()]);
  });

  it('creates a token and returns the secret', () => {
    const request: CreateTokenRequest = {
      name: 'laptop',
      expiresInDays: 30,
      scopes: ['kanop.mcp'],
      level: 'READ',
      projectIds: [3],
    };
    let secret = '';
    api.create(request).subscribe((created) => (secret = created.token));
    const req = http.expectOne('/api/v1/me/tokens');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ ...token(), token: 'jwt.value' }, { status: 201, statusText: 'Created' });
    expect(secret).toBe('jwt.value');
  });

  it('revokes a token by id', () => {
    api.revoke(7).subscribe();
    const req = http.expectOne('/api/v1/me/tokens/7');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});

describe('token model', () => {
  const now = Date.parse('2026-11-05T00:00:00Z');

  it('maps revoked before expired before active', () => {
    expect(tokenStatus(token(), now)).toBe('active');
    expect(tokenStatus(token({ expiresAt: '2026-11-04T00:00:00Z' }), now)).toBe('expired');
    expect(tokenStatus(token({ revoked: true, expiresAt: '2026-11-04T00:00:00Z' }), now)).toBe(
      'revoked',
    );
  });

  it('builds the client configuration with the server url and bearer header', () => {
    const config = JSON.parse(mcpClientConfig('https://kanop.test/mcp', 'abc'));
    expect(config.mcpServers.kanop.url).toBe('https://kanop.test/mcp');
    expect(config.mcpServers.kanop.headers.Authorization).toBe('Bearer abc');
  });
});
