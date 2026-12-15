// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  TUI_DARK_MODE,
  TUI_DARK_MODE_DEFAULT_KEY,
  TuiNotificationService,
  provideTaiga,
} from '@taiga-ui/core';
import { of } from 'rxjs';
import { brandingSettings } from '../../../core/admin/testing';
import { Branding } from '../../../core/branding/branding';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let http: HttpTestingController;
  let router: Router;
  let assignMock: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;

  function type(testId: string, value: string): void {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    el('kn-login-form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    open = vi.fn().mockReturnValue(of(undefined));
    await TestBed.configureTestingModule({
      imports: [
        Login,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                BAD_CREDENTIALS: 'Bad credentials',
                RATE_LIMITED: 'Too many attempts',
              },
              validation: { required: 'Required' },
              login: {
                subtitle: 'Welcome back to {{ name }}',
                throttled: 'Try again in {{ minutes }} min',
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
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    http
      .expectOne('/api/v1/auth/config')
      .flush({ registrationEnabled: true, oidcProviders: [], saml2Providers: [] });
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('renders the form and the register link when registration is enabled', () => {
    expect(el('kn-login-username-input')).toBeTruthy();
    expect(el('kn-login-password-input')).toBeTruthy();
    expect(el('kn-login-submit-button')).toBeTruthy();
    expect(el('kn-login-register-link')).toBeTruthy();
  });

  it('welcomes to Kanop with its mark by default', () => {
    expect(el('kn-login-brand-welcome').textContent?.trim()).toBe('Welcome back to Kanop');
    expect(el('kn-app-logo-mark')).toBeTruthy();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="kn-login-brand-message"]',
      ),
    ).toBeNull();
  });

  it('shows the organisation name, message and logo of the theme', async () => {
    const light = { url: '/light.png', version: 'l', mediaType: 'image/png' };
    TestBed.inject(Branding).set(brandingSettings({ logoLight: light }));
    await fixture.whenStable();
    expect(el('kn-login-brand-welcome').textContent?.trim()).toBe('Welcome back to Acme');
    expect(el('kn-login-brand-message').textContent).toBe('Use your Acme account.');
    expect(el('kn-app-logo-image').getAttribute('src')).toBe('./light.png');

    TestBed.inject(TUI_DARK_MODE).set(true);
    await fixture.whenStable();
    expect(el('kn-app-logo-image').getAttribute('src')).toBe(
      './api/v1/branding/assets/logo-dark?v=aa',
    );
    localStorage.removeItem(TUI_DARK_MODE_DEFAULT_KEY);
  });

  it('does not call the API when the form is empty', async () => {
    await submit();
    http.expectNone('/api/v1/auth/login');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Required');
  });

  it('navigates to the projects page after a successful login', async () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    type('kn-login-username-input', 'jdoe');
    type('kn-login-password-input', 'a-long-password');
    await submit();
    http.expectOne('/api/v1/auth/login').flush({ redirectUrl: null });
    http.expectOne('/api/v1/me').flush({ id: 1, username: 'jdoe' });
    expect(navigate).toHaveBeenCalledWith('/projects');
  });

  async function loginWith(redirectUrl: string | null, returnUrl?: string): Promise<void> {
    const assign = vi
      .spyOn(
        fixture.componentInstance as unknown as { assignLocation(url: string): void },
        'assignLocation',
      )
      .mockImplementation(() => undefined);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    if (returnUrl !== undefined) {
      router.navigateByUrl = vi.fn().mockResolvedValue(true);
      (fixture.componentInstance as unknown as { route: ActivatedRoute }).route = {
        snapshot: { queryParamMap: convertToParamMap({ returnUrl }) },
      } as ActivatedRoute;
    }
    type('kn-login-username-input', 'jdoe');
    type('kn-login-password-input', 'a-long-password');
    await submit();
    http.expectOne('/api/v1/auth/login').flush({ redirectUrl });
    http.expectOne('/api/v1/me').flush({ id: 1, username: 'jdoe' });
    assignMock = assign;
  }

  it('follows a same-origin redirectUrl', async () => {
    await loginWith(`${window.location.origin}/oauth2/authorize?x=1`);
    expect(assignMock).toHaveBeenCalledWith(`${window.location.origin}/oauth2/authorize?x=1`);
  });

  it('ignores a cross-origin redirectUrl', async () => {
    await loginWith('https://evil.example/steal');
    expect(assignMock).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/projects');
  });

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example'])(
    'rejects the returnUrl %s',
    async (returnUrl) => {
      await loginWith(null, returnUrl);
      expect(router.navigateByUrl).toHaveBeenCalledWith('/projects');
    },
  );

  it('keeps a relative returnUrl', async () => {
    await loginWith(null, '/projects/1');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/projects/1');
  });

  it('shows the translated backend error as a notification', async () => {
    type('kn-login-username-input', 'jdoe');
    type('kn-login-password-input', 'wrong-password');
    await submit();
    http
      .expectOne('/api/v1/auth/login')
      .flush({ code: 'BAD_CREDENTIALS' }, { status: 401, statusText: 'Unauthorized' });
    expect(open).toHaveBeenCalledWith(
      'Bad credentials',
      expect.objectContaining({ appearance: 'negative' }),
    );
  });

  async function refuseLogin(headers: Record<string, string>): Promise<void> {
    type('kn-login-username-input', 'jdoe');
    type('kn-login-password-input', 'a-long-password');
    await submit();
    http
      .expectOne('/api/v1/auth/login')
      .flush({ code: 'RATE_LIMITED' }, { status: 429, statusText: 'Too Many Requests', headers });
  }

  it.each([
    ['30', 'Try again in 1 min'],
    ['60', 'Try again in 1 min'],
    ['61', 'Try again in 2 min'],
    ['900', 'Try again in 15 min'],
  ])('tells a throttled sign-in to wait %s seconds as "%s"', async (retryAfter, message) => {
    await refuseLogin({ 'Retry-After': retryAfter });
    expect(open).toHaveBeenCalledWith(message, expect.objectContaining({ appearance: 'negative' }));
  });

  it('asks a throttled sign-in to retry later when the wait is not given', async () => {
    await refuseLogin({});
    expect(open).toHaveBeenCalledWith(
      'Too many attempts',
      expect.objectContaining({ appearance: 'negative' }),
    );
  });
});
