// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { VerifyEmail } from './verify-email';

describe('VerifyEmail', () => {
  let fixture: ComponentFixture<VerifyEmail>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function open(token: string | null): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        VerifyEmail,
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
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(VerifyEmail);
    await fixture.whenStable();
  }

  it('activates the account of the link and drops the token from the address bar', async () => {
    await open('the-token');
    const confirm = http.expectOne('/api/v1/auth/registration/confirm');
    expect(confirm.request.body).toEqual({ token: 'the-token' });
    expect(el('kn-verify-checking')).toBeTruthy();
    confirm.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(el('kn-verify-confirmed')).toBeTruthy();
    expect(el('kn-verify-login-button')!.getAttribute('href')).toBe('/login');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { token: null }, replaceUrl: true }),
    );
  });

  it('offers a new link for an invalid, expired or used link', async () => {
    await open('used-token');
    http
      .expectOne('/api/v1/auth/registration/confirm')
      .flush({ code: 'INVALID_VERIFICATION_TOKEN' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(el('kn-verify-invalid')).toBeTruthy();
    expect(el('kn-verify-email-input')).toBeTruthy();
    expect(el('kn-verify-confirmed')).toBeNull();
  });

  it('asks for the address without a link, then shows the same confirmation for any address', async () => {
    await open(null);
    http.expectNone('/api/v1/auth/registration/confirm');
    expect(el('kn-verify-invalid')).toBeNull();
    const input = el('kn-verify-email-input') as HTMLInputElement;
    input.value = 'alice@example.org';
    input.dispatchEvent(new Event('input'));
    el('kn-verify-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const resend = http.expectOne('/api/v1/auth/registration/resend');
    expect(resend.request.body).toEqual({ email: 'alice@example.org' });
    resend.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(el('kn-verify-confirmation')).toBeTruthy();
    expect(el('kn-verify-email-input')).toBeNull();
  });
});
