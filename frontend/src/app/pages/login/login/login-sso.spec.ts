// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { AuthConfig } from '../../../model/user';
import { Login } from './login';

describe('Login SSO', () => {
  const open = vi.fn(() => of(undefined));

  async function create(config: AuthConfig, error?: string) {
    await TestBed.configureTestingModule({
      imports: [
        Login,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              login: {
                failed: 'Sign-in failed',
                sso: {
                  signInWith: 'Sign in with {{ name }}',
                  errors: { sso_not_linked: 'Not linked' },
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(error ? { error } : {}) },
          },
        },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    http.expectOne('/api/v1/auth/config').flush(config);
    await fixture.whenStable();
    return fixture;
  }

  const el = (root: HTMLElement, id: string) =>
    root.querySelector<HTMLElement>(`[data-testid="${id}"]`);

  beforeEach(() => open.mockClear());

  it('hides the SSO block without providers', async () => {
    const fixture = await create({
      registrationEnabled: true,
      pushEnabled: true,
      oidcProviders: [],
      saml2Providers: [],
    });
    expect(el(fixture.nativeElement, 'kn-login-sso-list')).toBeNull();
    expect(el(fixture.nativeElement, 'kn-login-sso-separator')).toBeNull();
  });

  it('navigates to the provider login url on click', async () => {
    const fixture = await create({
      registrationEnabled: true,
      pushEnabled: true,
      oidcProviders: [{ id: 'corp', name: 'Corp', loginUrl: '/oauth2/authorization/corp' }],
      saml2Providers: [{ id: 'saml', name: 'Saml', loginUrl: 'https://evil.example/x' }],
    });
    const assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined);
    const corp = el(fixture.nativeElement, 'kn-login-sso-button-corp')!;
    expect(corp.textContent).toContain('Sign in with Corp');
    corp.click();
    expect(assign).toHaveBeenCalledWith('./oauth2/authorization/corp');
    el(fixture.nativeElement, 'kn-login-sso-button-saml')!.click();
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it('notifies a translated SSO error from the query parameter', async () => {
    await create(
      { registrationEnabled: true, pushEnabled: true, oidcProviders: [], saml2Providers: [] },
      'sso_not_linked',
    );
    expect(open).toHaveBeenCalledWith(
      'Not linked',
      expect.objectContaining({ appearance: 'negative' }),
    );
  });

  it('ignores an unknown error value', async () => {
    await create(
      { registrationEnabled: true, pushEnabled: true, oidcProviders: [], saml2Providers: [] },
      'whatever',
    );
    expect(open).not.toHaveBeenCalled();
  });
});
