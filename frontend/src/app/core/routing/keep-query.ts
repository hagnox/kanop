// SPDX-License-Identifier: AGPL-3.0-only
import { inject } from '@angular/core';
import { RedirectFunction, Router } from '@angular/router';

/**
 * Redirect to `path` with the query of the old url (a string `redirectTo` drops it). `:name`
 * segments of `path` take the old url's parameter of that name.
 */
export function keepQuery(path: string): RedirectFunction {
  return ({ params, queryParams }) =>
    inject(Router).createUrlTree(
      [path.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(params[name] ?? ''))],
      { queryParams },
    );
}
