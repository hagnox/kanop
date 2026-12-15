// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { User } from '../../model/user';
import { Auth } from '../auth/auth';
import { LanguageService } from './language';

const url = '/api/v1/me/preferences';
const user = { id: 1, username: 'ada' } as User;

describe('LanguageService', () => {
  let service: LanguageService;
  let http: HttpTestingController;
  let auth: Auth;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LanguageService);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function browserLanguage(language: string): void {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  }

  function changeBrowserLanguage(language: string): void {
    browserLanguage(language);
    window.dispatchEvent(new Event('languagechange'));
  }

  function signIn(serverLanguage: 'en' | 'fr'): void {
    auth.me.set(user);
    TestBed.tick();
    http
      .expectOne({ method: 'GET', url })
      .flush({ emailNotifications: false, language: serverLanguage });
  }

  it('persists the chosen language and applies it', () => {
    service.use('fr');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('fr');
    expect(localStorage.getItem('kn-lang')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('restores the stored language at init', () => {
    localStorage.setItem('kn-lang', 'fr');
    service.init();
    expect(service.preference()).toBe('fr');
    expect(service.active()).toBe('fr');
  });

  it('does not call the server while signed out', () => {
    service.use('fr');
    TestBed.tick();
    http.expectNone(url);
  });

  it('pushes the app language once after sign-in when the server differs', () => {
    service.use('fr');
    signIn('en');
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body).toEqual({ emailNotifications: false, language: 'fr' });
    put.flush({ emailNotifications: false, language: 'fr' });

    auth.me.set({ ...user });
    TestBed.tick();
    http.expectNone(url);
  });

  it('leaves the server alone when it already has the app language', () => {
    signIn('en');
    http.expectNone({ method: 'PUT', url });
  });

  it('syncs again after signing out and in', () => {
    signIn('en');
    auth.me.set(null);
    TestBed.tick();
    signIn('en');
  });

  it.each([
    ['fr-FR', 'fr'],
    ['fr', 'fr'],
    ['fr-CA', 'fr'],
    ['de-DE', 'en'],
    ['frr', 'en'],
    ['en-GB', 'en'],
  ])('defaults to System and resolves a %s browser to %s', (browser, expected) => {
    browserLanguage(browser);
    service.init();
    expect(service.preference()).toBe('system');
    expect(service.active()).toBe(expected);
    expect(document.documentElement.lang).toBe(expected);
    expect(localStorage.getItem('kn-lang')).toBeNull();
  });

  it('goes back to System: forgets the stored choice and follows the browser again', () => {
    browserLanguage('fr-FR');
    service.use('en');
    expect(localStorage.getItem('kn-lang')).toBe('en');

    service.use('system');
    expect(service.preference()).toBe('system');
    expect(localStorage.getItem('kn-lang')).toBeNull();
    expect(service.active()).toBe('fr');
  });

  it('follows a browser language change while System is selected', () => {
    browserLanguage('en-US');
    service.init();
    changeBrowserLanguage('fr-BE');
    expect(service.active()).toBe('fr');
    changeBrowserLanguage('de-AT');
    expect(service.active()).toBe('en');
  });

  it('keeps a chosen language when the browser language changes', () => {
    service.use('fr');
    changeBrowserLanguage('en-US');
    expect(service.preference()).toBe('fr');
    expect(service.active()).toBe('fr');
  });

  it('sends the resolved language to the server, never System', () => {
    browserLanguage('fr-FR');
    service.init();
    signIn('fr');
    service.use('en');
    http.expectOne({ method: 'GET', url }).flush({ emailNotifications: true, language: 'fr' });
    http.expectOne({ method: 'PUT', url }).flush({ emailNotifications: true, language: 'en' });

    service.use('system');
    http.expectOne({ method: 'GET', url }).flush({ emailNotifications: true, language: 'en' });
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body).toEqual({ emailNotifications: true, language: 'fr' });
    put.flush({ emailNotifications: true, language: 'fr' });
  });

  it('saves the new resolved language after a browser change while signed in', () => {
    signIn('en');
    changeBrowserLanguage('fr-FR');
    http.expectOne({ method: 'GET', url }).flush({ emailNotifications: false, language: 'en' });
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body).toEqual({ emailNotifications: false, language: 'fr' });
    put.flush({ emailNotifications: false, language: 'fr' });

    changeBrowserLanguage('fr-CA');
    http.expectNone(url);
  });

  it('saves a language switch for a signed-in user and ignores failures', () => {
    signIn('en');
    service.use('fr');
    http.expectOne({ method: 'GET', url }).flush(null, { status: 500, statusText: 'Error' });
    expect(service.active()).toBe('fr');

    service.use('en');
    http.expectOne({ method: 'GET', url }).flush({ emailNotifications: true, language: 'fr' });
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body).toEqual({ emailNotifications: true, language: 'en' });
    put.flush(null, { status: 400, statusText: 'Bad Request' });
    expect(service.active()).toBe('en');
  });
});
