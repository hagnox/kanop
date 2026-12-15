// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { OAuthConsent } from '../../model/oauth-consent';

/**
 * The consent asked by an OAuth client. The answer goes to the authorization endpoint with
 * XMLHttpRequest: asked for JSON, it returns the client's redirect URI instead of redirecting, so the
 * page opens it itself (a form post redirected to the client would break the form-action policy).
 */
@Service()
export class OAuthConsentApi {
  private readonly http = inject(HttpClient);

  details(clientId: string, scope: string): Observable<OAuthConsent> {
    return this.http.get<OAuthConsent>('/api/v1/oauth/consent', {
      params: { client_id: clientId, scope },
    });
  }

  /** Approves the given scopes, or cancels with none; emits where to send the browser. */
  answer(clientId: string, state: string, scopes: readonly string[]): Observable<string> {
    const body = new URLSearchParams({ client_id: clientId, state });
    for (const scope of scopes) {
      body.append('scope', scope);
    }
    return this.http
      .post<{ redirectUri: string }>('/oauth2/authorize', body.toString(), {
        // Set by hand: Angular sends a URLSearchParams body as JSON.
        headers: new HttpHeaders({
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        }),
      })
      .pipe(map((answer) => answer.redirectUri));
  }
}
