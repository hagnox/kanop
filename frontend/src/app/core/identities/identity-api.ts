// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { LinkResponse, LinkedIdentity } from '../../model/identity';

@Service()
export class IdentityApi {
  private readonly http = inject(HttpClient);

  list(): Observable<LinkedIdentity[]> {
    return this.http.get<LinkedIdentity[]>('/api/v1/me/identities');
  }

  link(registrationId: string): Observable<LinkResponse> {
    return this.http.post<LinkResponse>(
      `/api/v1/me/identities/link/${encodeURIComponent(registrationId)}`,
      null,
    );
  }

  unlink(id: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/me/identities/${id}`);
  }
}
