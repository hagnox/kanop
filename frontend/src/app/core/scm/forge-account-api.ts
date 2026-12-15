// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConnectionAccount, MyForgeAccount } from '../../model/scm';

/** Forge accounts: the caller's own (profile) and those of a connection (Product Owner, Scrum Master). */
@Service()
export class ForgeAccountApi {
  private readonly http = inject(HttpClient);

  mine(): Observable<MyForgeAccount[]> {
    return this.http.get<MyForgeAccount[]>('/api/v1/me/forge-accounts');
  }

  link(connectionId: number, login: string): Observable<MyForgeAccount> {
    return this.http.put<MyForgeAccount>(`/api/v1/me/forge-accounts/${connectionId}`, { login });
  }

  unlink(connectionId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/me/forge-accounts/${connectionId}`);
  }

  ofConnection(projectId: number, connectionId: number): Observable<ConnectionAccount[]> {
    return this.http.get<ConnectionAccount[]>(this.accounts(projectId, connectionId));
  }

  confirm(
    projectId: number,
    connectionId: number,
    accountId: number,
  ): Observable<ConnectionAccount> {
    return this.http.post<ConnectionAccount>(
      `${this.accounts(projectId, connectionId)}/${accountId}/confirm`,
      null,
    );
  }

  remove(projectId: number, connectionId: number, accountId: number): Observable<void> {
    return this.http.delete<void>(`${this.accounts(projectId, connectionId)}/${accountId}`);
  }

  private accounts(projectId: number, connectionId: number): string {
    return `/api/v1/projects/${projectId}/scm/connections/${connectionId}/accounts`;
  }
}
