// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { XSRF_COOKIE_NAME, withXsrfCookie } from './xsrf';

describe('withXsrfCookie', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let cookies: string;

  beforeEach(() => {
    cookies = '';
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => cookies);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXsrfCookie()), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    vi.restoreAllMocks();
  });

  function xsrfHeaderOfPost(): string | null {
    http.post('/api/v1/auth/logout', null).subscribe();
    return controller.expectOne('/api/v1/auth/logout').request.headers.get('X-XSRF-TOKEN');
  }

  it('reads the host-only __Host- cookie set by the server', () => {
    expect(XSRF_COOKIE_NAME).toBe('__Host-XSRF-TOKEN');
    cookies = 'XSRF-TOKEN=planted; __Host-XSRF-TOKEN=from-server';
    expect(xsrfHeaderOfPost()).toBe('from-server');
  });

  it('ignores a cookie without the prefix, which another host could have planted', () => {
    cookies = 'XSRF-TOKEN=planted';
    expect(xsrfHeaderOfPost()).toBeNull();
  });
});
