// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Auth } from './auth';

const EXCLUDED = ['/api/v1/me', '/api/v1/auth/login'];

/** The session is gone: forget the user and go to the login page, back here afterwards. */
export function signedOut(auth: Auth, router: Router): void {
  auth.clear();
  if (!router.url.startsWith('/login')) {
    void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
  }
}

export const unauthorizedInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        req.url.startsWith('/api') &&
        !EXCLUDED.some((url) => req.url.startsWith(url))
      ) {
        signedOut(auth, router);
      }
      return throwError(() => error);
    }),
  );
};
