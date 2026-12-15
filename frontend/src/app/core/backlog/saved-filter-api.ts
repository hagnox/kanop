// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SavedFilter, SavedFilterRequest } from '../../model/saved-filter';

@Service()
export class SavedFilterApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/saved-filters`;
  }

  /** The shared filters and the caller's own, by name. */
  list(projectId: number): Observable<SavedFilter[]> {
    return this.http.get<SavedFilter[]>(this.base(projectId));
  }

  create(projectId: number, request: SavedFilterRequest): Observable<SavedFilter> {
    return this.http.post<SavedFilter>(this.base(projectId), request);
  }

  update(projectId: number, id: number, request: SavedFilterRequest): Observable<SavedFilter> {
    return this.http.put<SavedFilter>(`${this.base(projectId)}/${id}`, request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/${id}`);
  }
}
