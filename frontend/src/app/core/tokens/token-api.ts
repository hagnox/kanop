// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ProgrammaticAccessState } from '../../model/programmatic-access';
import { AccessToken, CreateTokenRequest, CreatedAccessToken } from '../../model/token';

@Service()
export class TokenApi {
  private readonly http = inject(HttpClient);

  list(): Observable<AccessToken[]> {
    return this.http.get<AccessToken[]>('/api/v1/me/tokens');
  }

  create(request: CreateTokenRequest): Observable<CreatedAccessToken> {
    return this.http.post<CreatedAccessToken>('/api/v1/me/tokens', request);
  }

  access(): Observable<ProgrammaticAccessState> {
    return this.http.get<ProgrammaticAccessState>('/api/v1/me/tokens/access');
  }

  revoke(id: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/me/tokens/${id}`);
  }
}
