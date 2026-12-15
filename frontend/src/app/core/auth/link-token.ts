// SPDX-License-Identifier: AGPL-3.0-only
import { afterNextRender, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

/**
 * The one-time token of a mailed link (`?token=`). It stays in memory only: out of the history, of screen shares
 * and of the Referer of later requests, so it leaves the address bar after the first render, once the navigation
 * that opened the page is over. Call it in an injection context.
 */
export function takeLinkToken(): string | null {
  const token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  if (token) {
    const router = inject(Router);
    afterNextRender(() => {
      void router.navigate([], {
        queryParams: { token: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }
  return token;
}
