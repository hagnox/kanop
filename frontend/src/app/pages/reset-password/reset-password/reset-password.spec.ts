// SPDX-License-Identifier: AGPL-3.0-only
import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SpyLocation, provideLocationMocks } from '@angular/common/testing';
import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  let http: HttpTestingController;
  let root: HTMLElement;
  let settle: () => Promise<void>;
  const el = (testId: string) => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function configure(providers: (Provider | EnvironmentProviders)[]) {
    await TestBed.configureTestingModule({
      imports: [
        ResetPassword,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        ...providers,
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  }

  async function create(token: string | null) {
    await configure([
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
      },
    ]);
    const fixture = TestBed.createComponent(ResetPassword);
    root = fixture.nativeElement as HTMLElement;
    settle = () => fixture.whenStable();
    await settle();
  }

  /** Through the router, as the link of the reset e-mail opens the page. */
  async function open(url: string): Promise<SpyLocation> {
    await configure([
      provideRouter([{ path: 'reset-password', component: ResetPassword }]),
      provideLocationMocks(),
    ]);
    const harness = await RouterTestingHarness.create(url);
    root = harness.fixture.nativeElement as HTMLElement;
    settle = () => harness.fixture.whenStable();
    await settle();
    return TestBed.inject(Location) as SpyLocation;
  }

  async function submit(password: string, confirm: string): Promise<void> {
    for (const [id, value] of [
      ['kn-reset-password-input', password],
      ['kn-reset-confirm-input', confirm],
    ]) {
      const input = el(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    el('kn-reset-form')!.dispatchEvent(new Event('submit'));
    await settle();
  }

  it('asks for a new link when the token is missing', async () => {
    await create(null);
    expect(el('kn-reset-missing-token')).toBeTruthy();
    expect(el('kn-reset-submit-button')).toBeNull();
  });

  it('shows the language and theme switches', async () => {
    await create('abc');
    expect(el('kn-preferences-language-en-button')).toBeTruthy();
    expect(el('kn-preferences-theme-light-button')).toBeTruthy();
  });

  it('does not call the API when the passwords differ or are too short', async () => {
    await create('abc');
    await submit('a-long-enough-secret', 'something-else-entirely');
    await submit('short', 'short');
    http.expectNone('/api/v1/auth/password-reset/confirm');
  });

  it('changes the password and goes back to the login page', async () => {
    await create('abc');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await submit('a-long-enough-secret', 'a-long-enough-secret');
    const request = http.expectOne('/api/v1/auth/password-reset/confirm');
    expect(request.request.body).toEqual({ token: 'abc', newPassword: 'a-long-enough-secret' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('takes the token out of the address bar without a history entry and still sends it', async () => {
    const location = await open('/reset-password?token=abc&lang=fr');
    expect(location.path()).toBe('/reset-password?lang=fr');
    expect(location.urlChanges).toEqual([
      '/reset-password?token=abc&lang=fr',
      'replace: /reset-password?lang=fr',
    ]);
    await submit('a-long-enough-secret', 'a-long-enough-secret');
    const request = http.expectOne('/api/v1/auth/password-reset/confirm');
    expect(request.request.body).toEqual({ token: 'abc', newPassword: 'a-long-enough-secret' });
  });

  it('leaves an address without token as it is', async () => {
    const location = await open('/reset-password');
    expect(location.urlChanges).toEqual(['/reset-password']);
    expect(el('kn-reset-missing-token')).toBeTruthy();
  });

  it('explains an invalid or expired token', async () => {
    await create('abc');
    await submit('a-long-enough-secret', 'a-long-enough-secret');
    http
      .expectOne('/api/v1/auth/password-reset/confirm')
      .flush({ code: 'INVALID_RESET_TOKEN' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(el('kn-reset-invalid')).toBeTruthy();
  });
});
