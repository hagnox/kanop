// SPDX-License-Identifier: AGPL-3.0-only
import { effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Params } from '@angular/router';
import { DetailQuery } from './detail-query';

export interface QueryStateOptions {
  /** Every query param the state owns; one missing from `params` is removed from the URL. */
  readonly keys: readonly string[];
  /** The state as query params, read in a reactive context. */
  readonly params: () => Params;
  /** Sets the state from the URL. */
  readonly apply: (params: ParamMap) => void;
}

/**
 * Keeps page state (filters, a view) in the query params, so that a copied link opens the page as
 * it was shown. The URL is read at once, then each time it changes from outside (Back, Forward, a
 * link to the same page); a change of the state replaces the current history entry.
 */
export function bindQueryState(options: QueryStateOptions): void {
  const route = inject(ActivatedRoute);
  const query = inject(DetailQuery);
  const { keys } = options;
  const values = (params: Params): Record<string, string | null> =>
    Object.fromEntries(keys.map((key) => [key, params[key] == null ? null : String(params[key])]));

  options.apply(route.snapshot.queryParamMap);
  route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((url) => {
    // A navigation of ours is still to come: the state is already ahead of this URL, and applying
    // it would undo what was typed meanwhile.
    if (keys.some((key) => query.value(key) !== url.get(key))) {
      return;
    }
    const state = values(untracked(options.params));
    if (keys.some((key) => state[key] !== url.get(key))) {
      options.apply(url);
    }
  });
  effect(() => {
    const state = values(options.params());
    untracked(() => query.update(state));
  });
}
