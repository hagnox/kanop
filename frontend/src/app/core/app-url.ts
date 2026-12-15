// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Kanop can be served under a base path (`KANOP_BASE_PATH`): the server writes it into the `<base href>` of
 * `index.html`. The code and the server's answers name Kanop's own resources by their path from the
 * application root (`/api/v1/...`, `/oauth2/authorization/...`); `appUrl` turns such a path into a URL
 * relative to the document base, which the browser resolves under the base path. Absolute URLs (scheme or
 * `//`), `data:` and `blob:` URLs, and relative ones are returned as they are.
 */
export function appUrl(url: string): string {
  // './' keeps the rest a path: without it '/https://h/x' or '/javascript:x' would become an absolute URL.
  return url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')
    ? `./${url.slice(1)}`
    : url;
}

/** The absolute address of an application path, for links and settings copied out of the page. */
export function appAddress(document: Document, path: string): string {
  return new URL(appUrl(path), document.baseURI).href;
}
