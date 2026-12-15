// SPDX-License-Identifier: AGPL-3.0-only
import { HttpParams } from '@angular/common/http';

/** Query parameters of a paged admin list; filters without a value are left out. */
export function pageParams(
  page: number,
  size: number,
  filters: Record<string, string | null> = {},
): HttpParams {
  return filterParams(filters, new HttpParams().set('page', page).set('size', size));
}

/** Adds the filters that have a value to the parameters. */
export function filterParams(
  filters: Record<string, string | null>,
  params = new HttpParams(),
): HttpParams {
  for (const [key, value] of Object.entries(filters)) {
    if (value) {
      params = params.set(key, value);
    }
  }
  return params;
}
