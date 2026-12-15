// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Story } from '../../model/backlog';
import { Release, ReleaseRequest } from '../../model/planning';

@Service()
export class ReleaseApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, suffix = ''): string {
    return `/api/v1/projects/${projectId}/releases${suffix}`;
  }

  list(projectId: number): Observable<Release[]> {
    return this.http.get<Release[]>(this.url(projectId));
  }

  get(projectId: number, id: number): Observable<Release> {
    return this.http.get<Release>(this.url(projectId, `/${id}`));
  }

  create(projectId: number, request: ReleaseRequest): Observable<Release> {
    return this.http.post<Release>(this.url(projectId), request);
  }

  update(projectId: number, id: number, request: ReleaseRequest): Observable<Release> {
    return this.http.put<Release>(this.url(projectId, `/${id}`), request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(this.url(projectId, `/${id}`));
  }

  activate(projectId: number, id: number): Observable<Release> {
    return this.http.post<Release>(this.url(projectId, `/${id}/activate`), null);
  }

  close(projectId: number, id: number): Observable<Release> {
    return this.http.post<Release>(this.url(projectId, `/${id}/close`), null);
  }

  reopen(projectId: number, id: number): Observable<Release> {
    return this.http.post<Release>(this.url(projectId, `/${id}/reopen`), null);
  }

  /** Legacy release "Auto planning": fills the waiting sprints in order; returns the stories planned. */
  autoPlan(projectId: number, id: number, plannedVelocity: number): Observable<Story[]> {
    return this.http.post<Story[]>(this.url(projectId, `/${id}/auto-plan`), { plannedVelocity });
  }

  /** Legacy release "Unplan all": empties the waiting sprints; returns the stories unplanned. */
  unplanAll(projectId: number, id: number): Observable<Story[]> {
    return this.http.post<Story[]>(this.url(projectId, `/${id}/unplan-all`), null);
  }
}
