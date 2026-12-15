// SPDX-License-Identifier: AGPL-3.0-only
import { Signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, filter, finalize, of, switchMap, take } from 'rxjs';

/**
 * Builds the `requestClose` of a details panel: `confirm` (emits once unsaved edits may be lost),
 * then `close` once no request is `pending`. Closing destroys the panel and a destroyed
 * component's `output()` drops its emits (NG0953): an answer arriving after the close would never
 * reach the page's `(changed)`, which would keep showing the item as it was before. Calls made
 * while one is confirming or waiting are ignored. Must run in an injection context.
 */
export function closeWhenSettled(
  pending: Signal<boolean>,
  confirm: () => Observable<unknown>,
  close: () => void,
): () => void {
  const pending$ = toObservable(pending);
  let closing = false;
  return () => {
    if (closing) {
      return;
    }
    closing = true;
    confirm()
      .pipe(
        // The live signal is read too: the observable replays the value of its last effect run,
        // which may predate a request started in the same tick.
        switchMap(() =>
          pending()
            ? pending$.pipe(
                filter(() => !pending()),
                take(1),
              )
            : of(true),
        ),
        finalize(() => (closing = false)),
      )
      .subscribe(() => close());
  };
}
