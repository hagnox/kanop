// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ProfilePassword } from './profile-password';

describe('ProfilePassword', () => {
  let fixture: ComponentFixture<ProfilePassword>;
  let http: HttpTestingController;
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const errors = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tui-error')).map(
      (error) => error.textContent?.trim() ?? '',
    );

  function fill(current: string, password: string, confirm: string): void {
    for (const [testId, value] of [
      ['kn-profile-password-current-input', current],
      ['kn-profile-password-new-input', password],
      ['kn-profile-password-confirm-input', confirm],
    ]) {
      const input = el<HTMLInputElement>(testId)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  }

  async function submit(): Promise<void> {
    el<HTMLFormElement>('kn-profile-password-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProfilePassword,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { INVALID_PASSWORD: 'Wrong password' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    fixture = TestBed.createComponent(ProfilePassword);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('changes the password and clears the form', async () => {
    fill('old-password-123', 'another-long-secret', 'another-long-secret');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    await submit();
    const req = http.expectOne('/api/v1/me/password');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      currentPassword: 'old-password-123',
      newPassword: 'another-long-secret',
    });
    req.flush(null);
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-profile-password-new-input')?.value).toBe('');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'profile.password.saved',
      { appearance: 'positive' },
    );
  });

  it('checks the length and the confirmation before calling the server', async () => {
    fill('old', 'short', 'other');
    await submit();
    http.expectNone('/api/v1/me/password');
    expect(errors()).toContain('validation.minlength');
    expect(errors()).toContain('reset.mismatch');
  });

  it('shows a wrong current password under its field', async () => {
    fill('wrong-password', 'another-long-secret', 'another-long-secret');
    await submit();
    http
      .expectOne('/api/v1/me/password')
      .flush({ code: 'INVALID_PASSWORD' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(errors()).toContain('Wrong password');
    expect(TestBed.inject(TuiNotificationService).open).not.toHaveBeenCalled();
  });
});
