// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { User } from '../../model/user';
import { Auth } from './auth';

const USER: User = {
  id: 1,
  username: 'jdoe',
  email: 'jdoe@example.org',
  firstName: 'John',
  lastName: 'Doe',
  admin: false,
  passwordSet: true,
};

describe('Auth', () => {
  let service: Auth;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the current user into the me signal', () => {
    service.loadMe().subscribe();
    http.expectOne('/api/v1/me').flush(USER);
    expect(service.me()).toEqual(USER);
  });

  it('leaves me empty when anonymous', () => {
    service.loadMe().subscribe();
    http
      .expectOne('/api/v1/me')
      .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    expect(service.me()).toBeNull();
  });

  it('loads me only once through ensureLoaded', () => {
    service.ensureLoaded().subscribe();
    http.expectOne('/api/v1/me').flush(USER);
    service.ensureLoaded().subscribe();
    http.expectNone('/api/v1/me');
    expect(service.me()).toEqual(USER);
  });

  it('posts credentials as a form then loads the user', () => {
    let redirect: string | null | undefined;
    service
      .login('jdoe', 'secret-secret')
      .subscribe((response) => (redirect = response.redirectUrl));
    const request = http.expectOne('/api/v1/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(request.request.body.toString()).toBe('username=jdoe&password=secret-secret');
    request.flush({ redirectUrl: '/oauth2/authorize?x=1' });
    http.expectOne('/api/v1/me').flush(USER);
    expect(redirect).toBe('/oauth2/authorize?x=1');
    expect(service.me()).toEqual(USER);
  });

  it('propagates login errors without loading the user', () => {
    let status = 0;
    service.login('jdoe', 'wrong').subscribe({ error: (error) => (status = error.status) });
    http
      .expectOne('/api/v1/auth/login')
      .flush({ code: 'BAD_CREDENTIALS' }, { status: 401, statusText: 'Unauthorized' });
    http.expectNone('/api/v1/me');
    expect(status).toBe(401);
  });

  it('clears the user on logout', () => {
    service.me.set(USER);
    service.logout().subscribe();
    const request = http.expectOne('/api/v1/auth/logout');
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.me()).toBeNull();
  });

  it('updates the profile and the me signal', () => {
    service.me.set(USER);
    const profile = { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.org' };
    service.updateProfile(profile).subscribe();
    const request = http.expectOne('/api/v1/me');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(profile);
    request.flush({ ...USER, ...profile });
    expect(service.me()?.firstName).toBe('Jane');
  });

  it('changes the password', () => {
    service.changePassword('old-secret', 'a-new-long-secret').subscribe();
    const request = http.expectOne('/api/v1/me/password');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      currentPassword: 'old-secret',
      newPassword: 'a-new-long-secret',
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('registers an account', () => {
    const body = {
      username: 'jdoe',
      email: 'jdoe@example.org',
      password: 'a-long-password',
      firstName: 'John',
      lastName: 'Doe',
    };
    service.register(body).subscribe();
    const request = http.expectOne('/api/v1/auth/register');
    expect(request.request.body).toEqual(body);
    request.flush(null, { status: 202, statusText: 'Accepted' });
  });

  it('stores the public configuration', () => {
    service.loadConfig().subscribe();
    http
      .expectOne('/api/v1/auth/config')
      .flush({ registrationEnabled: true, oidcProviders: [], saml2Providers: [] });
    expect(service.config()?.registrationEnabled).toBe(true);
  });

  it('reads the public configuration once, and again only after a failed read', () => {
    service.ensureConfig();
    service.ensureConfig();
    http.expectOne('/api/v1/auth/config').flush(null, { status: 502, statusText: 'Bad Gateway' });
    service.ensureConfig();
    http
      .expectOne('/api/v1/auth/config')
      .flush({ registrationEnabled: true, oidcProviders: [], saml2Providers: [] });
    service.ensureConfig();
    http.expectNone('/api/v1/auth/config');
    expect(service.config()?.registrationEnabled).toBe(true);
  });
});
