// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Observable } from 'rxjs';
import { authGuard } from './auth-guard';

describe('authGuard', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function run(url: string): Observable<GuardResult> {
    return TestBed.runInInjectionContext(
      () =>
        authGuard(
          {} as ActivatedRouteSnapshot,
          { url } as RouterStateSnapshot,
        ) as Observable<GuardResult>,
    );
  }

  it('lets an authenticated user through', () => {
    let result: GuardResult | undefined;
    run('/projects').subscribe((value) => (result = value));
    http.expectOne('/api/v1/me').flush({ id: 1, username: 'jdoe' });
    expect(result).toBe(true);
  });

  it('redirects an anonymous user to the login page with the return url', () => {
    let result: GuardResult | undefined;
    run('/projects?x=1').subscribe((value) => (result = value));
    http
      .expectOne('/api/v1/me')
      .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe(
      '/login?returnUrl=%2Fprojects%3Fx%3D1',
    );
  });
});
