// SPDX-License-Identifier: AGPL-3.0-only
import { withXsrfConfiguration } from '@angular/common/http';

/**
 * The CSRF cookie of the backend. Browsers keep a `__Host-` cookie only when its own host set it (Secure,
 * no domain, path /), so a value planted by another host is never echoed.
 */
export const XSRF_COOKIE_NAME = '__Host-XSRF-TOKEN';

/** Echoes the CSRF cookie in the `X-XSRF-TOKEN` header of same-origin writes (Angular's default header). */
export function withXsrfCookie() {
  return withXsrfConfiguration({ cookieName: XSRF_COOKIE_NAME });
}
