// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../model/page';
import { AdminUser, AdminUserFilter, CreateUserRequest, UpdateUserRequest } from '../../model/user';
import { pageParams } from './page-params';

const BASE = '/api/v1/admin/users';

@Service()
export class AdminUsersApi {
  private readonly http = inject(HttpClient);

  list(filter: AdminUserFilter, page: number, size: number): Observable<Page<AdminUser>> {
    return this.http.get<Page<AdminUser>>(BASE, {
      params: pageParams(page, size, { query: filter.query, state: filter.state }),
    });
  }

  create(request: CreateUserRequest): Observable<AdminUser> {
    return this.http.post<AdminUser>(BASE, request);
  }

  update(id: number, request: UpdateUserRequest): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${BASE}/${id}`, request);
  }

  setEnabled(id: number, enabled: boolean): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${BASE}/${id}/enabled`, { enabled });
  }

  /** The user's browser sessions end (backend rule): their next sign-in carries the new right. */
  setAdmin(id: number, admin: boolean): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${BASE}/${id}/admin`, { admin });
  }

  /** Activates a self-registered account waiting for its link; an active account comes back unchanged. */
  activate(id: number): Observable<AdminUser> {
    return this.http.post<AdminUser>(`${BASE}/${id}/activation`, null);
  }

  setPassword(id: number, password: string): Observable<void> {
    return this.http.put<void>(`${BASE}/${id}/password`, { password });
  }
}
