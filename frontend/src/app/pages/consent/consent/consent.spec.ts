// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Mock, vi } from 'vitest';
import { OAuthConsent } from '../../../model/oauth-consent';
import { Consent } from './consent';

const DETAILS: OAuthConsent = {
  clientId: 'kanop-mcp',
  clientName: 'kanop-mcp',
  scopes: ['profile', 'kanop.mcp'],
  approvedScopes: ['kanop.api'],
};
const QUERY = { client_id: 'kanop-mcp', scope: 'openid profile kanop.mcp', state: 'st=1' };

describe('Consent', () => {
  let http: HttpTestingController;
  let root: HTMLElement;
  let assign: Mock;
  let notify: Mock;
  let settle: () => Promise<void>;
  const el = (testId: string) => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function create(query: Record<string, string>) {
    notify = vi.fn(() => of(undefined));
    await TestBed.configureTestingModule({
      imports: [
        Consent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: notify } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Consent);
    assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined) as unknown as Mock;
    root = fixture.nativeElement as HTMLElement;
    settle = () => fixture.whenStable();
    await settle();
  }

  async function loaded(details: OAuthConsent = DETAILS) {
    await create(QUERY);
    const request = http.expectOne(
      (r) => r.url === '/api/v1/oauth/consent' && r.params.get('client_id') === 'kanop-mcp',
    );
    expect(request.request.params.get('scope')).toBe('openid profile kanop.mcp');
    request.flush(details);
    await settle();
  }

  afterEach(() => http.verify());

  it('shows the client, the scopes to approve and those approved before', async () => {
    await loaded();

    expect(el('kn-consent-client')?.textContent).toContain('consent.subtitle');
    expect(el('kn-consent-scope-profile')?.textContent).toContain('consent.scope.profile');
    expect(el('kn-consent-scope-kanop.mcp')?.textContent).toContain('consent.scope.mcp');
    expect(el('kn-consent-approved-kanop.api')?.textContent).toContain('consent.scope.api');
    expect(el('kn-consent-allow-button')).not.toBeNull();
    expect(el('kn-consent-cancel-button')).not.toBeNull();
  });

  it('shows a scope it does not know by its name', async () => {
    await loaded({ ...DETAILS, scopes: ['other.scope'], approvedScopes: [] });

    expect(el('kn-consent-scope-other.scope')?.textContent).toContain('other.scope');
    expect(el('kn-consent-approved')).toBeNull();
  });

  it('allows every listed scope and opens where the server sends the browser', async () => {
    await loaded();

    el('kn-consent-allow-button')!.click();
    const post = http.expectOne('/oauth2/authorize');
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('Accept')).toBe('application/json');
    expect(post.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(post.request.body).toBe(
      'client_id=kanop-mcp&state=st%3D1&scope=profile&scope=kanop.mcp',
    );
    post.flush({ redirectUri: 'http://127.0.0.1:6274/oauth/callback?code=c&state=x' });
    await settle();

    expect(assign).toHaveBeenCalledWith('http://127.0.0.1:6274/oauth/callback?code=c&state=x');
  });

  it('cancels with no scope', async () => {
    await loaded();

    el('kn-consent-cancel-button')!.click();
    const post = http.expectOne('/oauth2/authorize');
    expect(post.request.body).toBe('client_id=kanop-mcp&state=st%3D1');
    post.flush({ redirectUri: 'http://127.0.0.1:6274/oauth/callback?error=access_denied' });
    await settle();

    expect(assign).toHaveBeenCalledWith('http://127.0.0.1:6274/oauth/callback?error=access_denied');
  });

  it('stays on the page and tells the user when the answer fails', async () => {
    await loaded();

    el('kn-consent-allow-button')!.click();
    http.expectOne('/oauth2/authorize').flush(null, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(assign).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('consent.answerError', { appearance: 'negative' });
    expect(el('kn-consent-allow-button')).not.toBeNull();
  });

  it('says the request cannot be read when the details fail', async () => {
    await create(QUERY);
    http
      .expectOne((r) => r.url === '/api/v1/oauth/consent')
      .flush(null, {
        status: 404,
        statusText: 'Not Found',
      });
    await settle();

    expect(el('kn-consent-error')).not.toBeNull();
    expect(el('kn-consent-allow-button')).toBeNull();
  });

  it('asks nothing when opened without a client or a state', async () => {
    await create({ client_id: 'kanop-mcp' });

    http.expectNone((r) => r.url === '/api/v1/oauth/consent');
    expect(el('kn-consent-incomplete')).not.toBeNull();
  });
});
