// SPDX-License-Identifier: AGPL-3.0-only
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ClientId } from './client-id';
import { CLIENT_HEADER } from './wire';

export const clientIdInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api')) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [CLIENT_HEADER]: inject(ClientId).value() } }));
};
