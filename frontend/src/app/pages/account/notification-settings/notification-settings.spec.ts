// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { NotificationSettings } from './notification-settings';

const url = '/api/v1/me/preferences';

describe('NotificationSettings', () => {
  let fixture: ComponentFixture<NotificationSettings>;
  let http: HttpTestingController;
  const notify = vi.fn(() => of(undefined));

  const el = <T extends HTMLElement = HTMLElement>(testId: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        NotificationSettings,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: { UNKNOWN: 'Something went wrong' },
              preferences: {
                languageNote: 'Emails are sent in {{language}}.',
                languages: { en: 'English', fr: 'French' },
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationSettings);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function loaded(emailNotifications = true): Promise<HTMLInputElement> {
    expect(el('kn-notification-settings-loading')).toBeTruthy();
    http.expectOne(url).flush({ emailNotifications, language: 'en' });
    await fixture.whenStable();
    return el<HTMLInputElement>('kn-notification-settings-email-switch')!;
  }

  async function toggle(input: HTMLInputElement): Promise<void> {
    input.click();
    await fixture.whenStable();
  }

  it('saves the switch on change with the app language and confirms it', async () => {
    const input = await loaded(true);
    await vi.waitFor(() => expect(input.checked).toBe(true));
    await toggle(input);
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ emailNotifications: false, language: 'en' });
    request.flush({ emailNotifications: false, language: 'en' });
    await fixture.whenStable();
    expect(input.checked).toBe(false);
    expect(notify).toHaveBeenCalledWith('preferences.saved', { appearance: 'positive' });
  });

  it('reverts the switch when the save fails', async () => {
    const input = await loaded(false);
    await vi.waitFor(() => expect(input.checked).toBe(false));
    await toggle(input);
    expect(input.checked).toBe(true);
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    await vi.waitFor(() => expect(input.checked).toBe(false));
    expect(notify).toHaveBeenCalledWith('Something went wrong', { appearance: 'negative' });
  });

  it('shows the load error and retries', async () => {
    http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-notification-settings-error')?.textContent).toContain('preferences.loadError');
    expect(el('kn-notification-settings-error')?.textContent).toContain('Something went wrong');
    el('kn-notification-settings-retry-button')!.click();
    await fixture.whenStable();
    http.expectOne(url).flush({ emailNotifications: true, language: 'en' });
    await fixture.whenStable();
    expect(el('kn-notification-settings-email-switch')).toBeTruthy();
  });

  it('names the interface language used for emails', async () => {
    await loaded(true);
    expect(el('kn-notification-settings-language-note')?.textContent?.trim()).toBe(
      'Emails are sent in English.',
    );
  });
});
