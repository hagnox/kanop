// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  let fixture: ComponentFixture<ForgotPassword>;
  let http: HttpTestingController;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function submit(email: string): Promise<void> {
    const input = el('kn-forgot-email-input') as HTMLInputElement;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    el('kn-forgot-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ForgotPassword,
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
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ForgotPassword);
    await fixture.whenStable();
  });

  it('shows the language and theme switches', () => {
    expect(el('kn-preferences-language-fr-button')).toBeTruthy();
    expect(el('kn-preferences-theme-dark-button')).toBeTruthy();
  });

  it('does not call the API for an invalid email', async () => {
    await submit('not-an-email');
    http.expectNone('/api/v1/auth/password-reset/request');
    expect(el('kn-forgot-confirmation')).toBeNull();
  });

  it('shows the confirmation once the request is accepted', async () => {
    await submit('alice@example.org');
    const request = http.expectOne('/api/v1/auth/password-reset/request');
    expect(request.request.body).toEqual({ email: 'alice@example.org' });
    request.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(el('kn-forgot-confirmation')).toBeTruthy();
    expect(el('kn-forgot-email-input')).toBeNull();
  });

  it('keeps the form when the request fails', async () => {
    await submit('alice@example.org');
    http
      .expectOne('/api/v1/auth/password-reset/request')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-forgot-confirmation')).toBeNull();
    expect(el('kn-forgot-submit-button')).toBeTruthy();
  });
});
