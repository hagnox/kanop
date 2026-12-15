// SPDX-License-Identifier: AGPL-3.0-only
/** One page of a server-paged list (backend `PageDto`). */
export interface Page<T> {
  items: T[];
  total: number;
}
