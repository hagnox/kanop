// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ConfirmEmail } from './confirm-email';

describe('ConfirmEmail', () => {
  let fixture: ComponentFixture<ConfirmEmail>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function open(token: string | null): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        ConfirmEmail,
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
          useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ConfirmEmail);
    await fixture.whenStable();
  }

  async function answer(status: number, code?: string): Promise<void> {
    http
      .expectOne('/api/v1/auth/email-change/confirm')
      .flush(code ? { code } : null, { status, statusText: String(status) });
    await fixture.whenStable();
  }

  it('confirms the new address of the link, reloads the user and drops the token', async () => {
    await open('the-token');
    const confirm = http.expectOne('/api/v1/auth/email-change/confirm');
    expect(confirm.request.body).toEqual({ token: 'the-token' });
    expect(el('kn-confirm-email-checking')).toBeTruthy();
    confirm.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    http.expectOne('/api/v1/me').flush({ id: 1, email: 'alice.new@example.org' });
    expect(el('kn-confirm-email-confirmed')).toBeTruthy();
    expect(el('kn-confirm-email-profile-button')!.getAttribute('href')).toBe('/profile');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { token: null }, replaceUrl: true }),
    );
  });

  it.each([
    [400, 'INVALID_VERIFICATION_TOKEN', 'invalid'],
    [409, 'EMAIL_TAKEN', 'taken'],
    [500, 'INTERNAL_ERROR', 'failed'],
  ])('tells a %s %s answer apart', async (status, code, state) => {
    await open('the-token');
    await answer(status, code);
    expect(el('kn-confirm-email-error')!.dataset['outcome']).toBe(state);
    expect(el('kn-confirm-email-confirmed')).toBeNull();
    http.expectNone('/api/v1/me');
  });

  it('calls nothing without a link', async () => {
    await open(null);
    http.expectNone('/api/v1/auth/email-change/confirm');
    expect(el('kn-confirm-email-error')!.dataset['outcome']).toBe('invalid');
  });
});
