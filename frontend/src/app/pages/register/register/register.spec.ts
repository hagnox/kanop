// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Register } from './register';

describe('Register', () => {
  let fixture: ComponentFixture<Register>;
  let open: ReturnType<typeof vi.spyOn>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Register,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              register: { checkMailbox: 'Check {{ email }}', awaitsApproval: 'Wait for an admin' },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    open = vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    fixture = TestBed.createComponent(Register);
    await fixture.whenStable();
  });

  const fill = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  async function fillForm(): Promise<void> {
    await fill('kn-register-username-input', 'alice');
    await fill('kn-register-firstname-input', 'Alice');
    await fill('kn-register-lastname-input', 'Doe');
    await fill('kn-register-email-input', 'alice@example.org');
    await fill('kn-register-password-input', 'a-long-enough-password');
  }

  it('shows one confirmation for every accepted registration, taken e-mail or not', async () => {
    const http = TestBed.inject(HttpTestingController);
    await fillForm();
    el('kn-register-form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne('/api/v1/auth/register');
    expect(request.request.body).toEqual(
      expect.objectContaining({ email: 'alice@example.org', language: 'en' }),
    );
    request.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(el('kn-register-confirmation')!.textContent).toContain('Check alice@example.org');
    expect(el('kn-register-username-input')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('sends the activation link again to the registered address', async () => {
    const http = TestBed.inject(HttpTestingController);
    await fillForm();
    el('kn-register-form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/api/v1/auth/register').flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    el('kn-register-resend-button')!.click();
    const resend = http.expectOne('/api/v1/auth/registration/resend');
    expect(resend.request.body).toEqual({ email: 'alice@example.org' });
    resend.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(el('kn-register-resent')).toBeTruthy();
    expect(el('kn-register-resend-button')).toBeNull();
  });

  it('promises no link when the server sends no mail: an administrator activates the account', async () => {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/auth/config').flush({
      registrationEnabled: true,
      registrationNeedsApproval: true,
      pushEnabled: true,
      oidcProviders: [],
      saml2Providers: [],
    });
    await fixture.whenStable();
    await fillForm();
    el('kn-register-form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/api/v1/auth/register').flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(el('kn-register-confirmation')!.textContent).toContain('Wait for an admin');
    expect(el('kn-register-confirmation')!.textContent).not.toContain('Check');
    expect(el('kn-register-resend-button')).toBeNull();
  });

  it('does not submit an invalid form', async () => {
    el('kn-register-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el('kn-register-submit-button')).toBeTruthy();
  });

  it('clears the field errors when the server answers an unrecognised code', async () => {
    const http = TestBed.inject(HttpTestingController);
    await fillForm();
    const form = el('kn-register-form')!;
    form.dispatchEvent(new Event('submit'));
    http
      .expectOne('/api/v1/auth/register')
      .flush({ code: 'USERNAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(form.textContent).toContain('errors.USERNAME_TAKEN');
    form.dispatchEvent(new Event('submit'));
    http
      .expectOne('/api/v1/auth/register')
      .flush({ code: 'BOOM' }, { status: 500, statusText: 'E' });
    await fixture.whenStable();
    expect(form.textContent).not.toContain('errors.USERNAME_TAKEN');
  });
});

describe('Register with an invitation link', () => {
  let fixture: ComponentFixture<Register>;
  let http: HttpTestingController;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Register,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'secret' }) } },
        },
      ],
    }).compileComponents();
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Register);
    await fixture.whenStable();
    http.expectOne('/api/v1/auth/config').flush({
      registrationEnabled: false,
      registrationNeedsApproval: false,
      pushEnabled: true,
      oidcProviders: [],
      saml2Providers: [],
    });
  });

  const fill = async (testId: string, value: string) => {
    const input = el(testId) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  async function registerWith(approvalNeeded: boolean) {
    const preview = http.expectOne('/api/v1/auth/invitation');
    expect(preview.request.body).toEqual({ token: 'secret' });
    preview.flush({
      email: 'guest@example.org',
      targetType: 'PROJECT',
      targetName: 'Kanop',
      role: 'STAKEHOLDER',
      invitedBy: 'Sam Master',
      expiresAt: '2026-12-15T10:00:00Z',
      approvalNeeded,
    });
    await fixture.whenStable();
    expect(el('kn-register-invitation')).toBeTruthy();
    expect(el('kn-register-disabled-notice')).toBeNull();
    const email = el('kn-register-email-input') as HTMLInputElement;
    expect(email.value).toBe('guest@example.org');
    expect(email.disabled).toBe(true);
    await fill('kn-register-username-input', 'guest');
    await fill('kn-register-firstname-input', 'Guest');
    await fill('kn-register-lastname-input', 'User');
    await fill('kn-register-password-input', 'a-long-enough-password');
    el('kn-register-form')!.dispatchEvent(new Event('submit'));
    const register = http.expectOne('/api/v1/auth/register');
    expect(register.request.body).toEqual(
      expect.objectContaining({ email: 'guest@example.org', invitationToken: 'secret' }),
    );
    register.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
  }

  it('fixes the invited address, opens a closed registration and sends the link', async () => {
    await registerWith(false);
    expect(el('kn-register-joined-login')).toBeTruthy();
    expect(el('kn-register-resend-button')).toBeNull();
    expect(el('kn-register-confirmation')?.textContent).toContain('register.invitationJoined');
    expect(el('kn-register-login-link')).toBeNull();
  });

  it('says that an administrator activates the account when the link was not mailed', async () => {
    await registerWith(true);
    expect(el('kn-register-confirmation')?.textContent).toContain(
      'register.invitationAwaitsApproval',
    );
    expect(el('kn-register-joined-login')).toBeNull();
  });

  it('says when the link no longer works', async () => {
    http
      .expectOne('/api/v1/auth/invitation')
      .flush({ code: 'INVITATION_INVALID' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(el('kn-register-invitation-invalid')).toBeTruthy();
    expect(el('kn-register-disabled-notice')).toBeTruthy();
  });
});
