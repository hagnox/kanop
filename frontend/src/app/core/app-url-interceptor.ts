// SPDX-License-Identifier: AGPL-3.0-only
import { HttpInterceptorFn } from '@angular/common/http';
import { appUrl } from './app-url';

/** Sends application paths (`/api/v1/...`, `/i18n/...`) under the base path; registered last. */
export const appUrlInterceptor: HttpInterceptorFn = (req, next) => {
  const url = appUrl(req.url);
  return next(url === req.url ? req : req.clone({ url }));
};
