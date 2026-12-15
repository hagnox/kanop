// SPDX-License-Identifier: AGPL-3.0-only
import { RedirectCommand, Router, UrlTree } from '@angular/router';

/**
 * Path segments of the URL being navigated to. Route guards get only the segments left to match,
 * so the ones above them (`projects`, the project) come from here.
 */
export function navigationPaths(router: Router): string[] {
  const segments =
    router.currentNavigation()?.extractedUrl.root.children['primary']?.segments ?? [];
  return segments.map((segment) => segment.path);
}

/**
 * Redirects from an older form of an address in one step. An address opened on a fresh load is
 * replaced, so Back never returns to it; a link followed inside the app keeps the page it left.
 */
export function redirectInPlace(router: Router, tree: UrlTree): RedirectCommand {
  const replaceUrl = !router.navigated || !!router.currentNavigation()?.extras.replaceUrl;
  return new RedirectCommand(tree, { replaceUrl });
}
