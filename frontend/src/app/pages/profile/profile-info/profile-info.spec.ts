// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { User } from '../../../model/user';
import { ProfileInfo } from './profile-info';

describe('ProfileInfo', () => {
  let fixture: ComponentFixture<ProfileInfo>;
  let http: HttpTestingController;
  const ada: User = {
    id: 1,
    username: 'ada',
    email: 'ada@x.io',
    firstName: 'Ada',
    lastName: 'Lovelace',
    admin: true,
    passwordSet: true,
  };
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const text = (testId: string) => el(testId)?.textContent?.trim();

  function type(testId: string, value: string): void {
    const input = el<HTMLInputElement>(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    el<HTMLFormElement>('kn-profile-info-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProfileInfo,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                EMAIL_TAKEN: 'E-mail taken',
                INVALID_PASSWORD: 'Wrong password',
                RATE_LIMITED: 'Too many attempts',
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
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    fixture = TestBed.createComponent(ProfileInfo);
  });

  afterEach(() => http.verify());

  it('fills the form with the account of the signed-in user', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    expect(text('kn-profile-info-name')).toBe('Ada Lovelace');
    expect(text('kn-profile-info-username')).toBe('ada');
    expect(text('kn-profile-info-admin-badge')).toBe('profile.info.administrator');
    expect(el<HTMLInputElement>('kn-profile-info-first-name-input')?.value).toBe('Ada');
    expect(el<HTMLInputElement>('kn-profile-info-email-input')?.value).toBe('ada@x.io');
    expect(el<HTMLButtonElement>('kn-profile-info-save-button')?.disabled).toBe(true);
    expect(el('kn-profile-password-form')).toBeNull();
  });

  it('falls back to the username without a full name and shows no admin badge', async () => {
    TestBed.inject(Auth).me.set({ ...ada, firstName: '', lastName: '', admin: false });
    await fixture.whenStable();
    expect(text('kn-profile-info-name')).toBe('ada');
    expect(text('kn-profile-info-admin-badge')).toBeUndefined();
  });

  it('saves the names and the e-mail, then updates the signed-in user', async () => {
    const auth = TestBed.inject(Auth);
    auth.me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-last-name-input', ' Byron ');
    await fixture.whenStable();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await submit();
    const req = http.expectOne('/api/v1/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ firstName: 'Ada', lastName: 'Byron', email: 'ada@x.io' });
    req.flush({ ...ada, lastName: 'Byron' });
    await fixture.whenStable();
    expect(auth.me()?.lastName).toBe('Byron');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith('profile.info.saved', {
      appearance: 'positive',
    });
  });

  it('blocks invalid values before calling the server', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-first-name-input', '');
    type('kn-profile-info-email-input', 'not-an-email');
    await submit();
    http.expectNone('/api/v1/me');
    const errors = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tui-error'),
    ).map((error) => error.textContent?.trim());
    expect(errors).toContain('validation.required');
    expect(errors).toContain('validation.email');
  });

  it('asks for the current password only when the e-mail really changes', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    expect(el('kn-profile-info-current-password-input')).toBeNull();
    type('kn-profile-info-email-input', 'ada@new.io');
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-profile-info-current-password-input')?.type).toBe('password');
    expect(text('kn-profile-info-current-password-hint')).toBe('profile.info.currentPasswordHint');
    type('kn-profile-info-email-input', ' ADA@x.io ');
    await fixture.whenStable();
    expect(el('kn-profile-info-current-password-input')).toBeNull();
  });

  it('does not send an e-mail change without the current password', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-email-input', 'ada@new.io');
    await submit();
    http.expectNone('/api/v1/me');
    expect(text('kn-profile-info-current-password-error')).toBe('validation.required');
  });

  it('sends the current password with the new e-mail and shows a wrong one under its field', async () => {
    const auth = TestBed.inject(Auth);
    auth.me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-email-input', 'ada@new.io');
    await fixture.whenStable();
    type('kn-profile-info-current-password-input', 'not-the-password');
    await submit();
    const req = http.expectOne('/api/v1/me');
    expect(req.request.body).toEqual({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@new.io',
      currentPassword: 'not-the-password',
    });
    req.flush({ code: 'INVALID_PASSWORD' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(text('kn-profile-info-current-password-error')).toBe('Wrong password');
    expect(TestBed.inject(TuiNotificationService).open).not.toHaveBeenCalled();
    expect(auth.me()?.email).toBe('ada@x.io');

    type('kn-profile-info-current-password-input', 'correct-horse-battery');
    await submit();
    http.expectOne('/api/v1/me').flush({ ...ada, pendingEmail: 'ada@new.io' });
    await fixture.whenStable();
    expect(auth.me()?.email).toBe('ada@x.io');
    expect(el<HTMLInputElement>('kn-profile-info-email-input')?.value).toBe('ada@x.io');
    expect(text('kn-profile-info-pending-email-text')).toBe('profile.info.pendingTitle');
    expect(el('kn-profile-info-current-password-input')).toBeNull();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'profile.info.emailPending',
      { appearance: 'positive' },
    );
  });

  it('shows no pending change block without a pending address', async () => {
    TestBed.inject(Auth).me.set({ ...ada, pendingEmail: null });
    await fixture.whenStable();
    expect(el('kn-profile-info-pending-email')).toBeNull();
  });

  it('mails the link of the pending change again', async () => {
    TestBed.inject(Auth).me.set({ ...ada, pendingEmail: 'ada@new.io' });
    await fixture.whenStable();
    el('kn-profile-info-pending-resend-button')!.click();
    await fixture.whenStable();
    const req = http.expectOne('/api/v1/me/email-change/resend');
    expect(req.request.method).toBe('POST');
    expect(el<HTMLButtonElement>('kn-profile-info-pending-cancel-button')?.disabled).toBe(true);
    req.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'profile.info.pendingResent',
      { appearance: 'positive' },
    );
    expect(el('kn-profile-info-pending-email')).toBeTruthy();
  });

  it('reports a refused new link', async () => {
    TestBed.inject(Auth).me.set({ ...ada, pendingEmail: 'ada@new.io' });
    await fixture.whenStable();
    el('kn-profile-info-pending-resend-button')!.click();
    http
      .expectOne('/api/v1/me/email-change/resend')
      .flush({ code: 'RATE_LIMITED' }, { status: 429, statusText: 'Too Many Requests' });
    await fixture.whenStable();
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'Too many attempts',
      expect.objectContaining({ appearance: 'negative', label: 'profile.info.pendingFailed' }),
    );
    expect(el<HTMLButtonElement>('kn-profile-info-pending-cancel-button')?.disabled).toBe(false);
  });

  it('cancels the pending change and hides its block', async () => {
    const auth = TestBed.inject(Auth);
    auth.me.set({ ...ada, pendingEmail: 'ada@new.io' });
    await fixture.whenStable();
    el('kn-profile-info-pending-cancel-button')!.click();
    const req = http.expectOne('/api/v1/me/email-change');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(auth.me()?.pendingEmail).toBeNull();
    expect(el('kn-profile-info-pending-email')).toBeNull();
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'profile.info.pendingCanceled',
      { appearance: 'positive' },
    );
  });

  it('leaves the e-mail of an account without a password to an administrator', async () => {
    TestBed.inject(Auth).me.set({ ...ada, passwordSet: false });
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-profile-info-email-input')?.readOnly).toBe(true);
    expect(text('kn-profile-info-email-admin-hint')).toBe('profile.info.emailByAdmin');
    expect(el('kn-profile-info-current-password-input')).toBeNull();
  });

  it('shows a taken e-mail under its field', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-email-input', 'bob@x.io');
    await fixture.whenStable();
    type('kn-profile-info-current-password-input', 'correct-horse-battery');
    await submit();
    http
      .expectOne('/api/v1/me')
      .flush({ code: 'EMAIL_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('E-mail taken');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('clears the field errors when the server answers an unrecognised code', async () => {
    TestBed.inject(Auth).me.set(ada);
    await fixture.whenStable();
    type('kn-profile-info-email-input', 'bob@x.io');
    await fixture.whenStable();
    type('kn-profile-info-current-password-input', 'correct-horse-battery');
    await submit();
    http
      .expectOne('/api/v1/me')
      .flush({ code: 'EMAIL_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('E-mail taken');
    await submit();
    http.expectOne('/api/v1/me').flush({ code: 'BOOM' }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('E-mail taken');
  });
});
