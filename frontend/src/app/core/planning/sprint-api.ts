// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Story } from '../../model/backlog';
import { Sprint, SprintRequest, SprintState } from '../../model/planning';

@Service()
export class SprintApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}`;
  }

  listByRelease(projectId: number, releaseId: number): Observable<Sprint[]> {
    return this.http.get<Sprint[]>(`${this.base(projectId)}/releases/${releaseId}/sprints`);
  }

  list(projectId: number): Observable<Sprint[]> {
    return this.http.get<Sprint[]>(`${this.base(projectId)}/sprints`);
  }

  listByState(projectId: number, state: SprintState): Observable<Sprint[]> {
    return this.http.get<Sprint[]>(`${this.base(projectId)}/sprints`, {
      params: new HttpParams().set('state', state),
    });
  }

  get(projectId: number, id: number | string): Observable<Sprint> {
    return this.http.get<Sprint>(`${this.base(projectId)}/sprints/${id}`);
  }

  create(projectId: number, releaseId: number, request: SprintRequest): Observable<Sprint> {
    return this.http.post<Sprint>(`${this.base(projectId)}/releases/${releaseId}/sprints`, request);
  }

  generate(projectId: number, releaseId: number, durationDays: number): Observable<Sprint[]> {
    return this.http.post<Sprint[]>(
      `${this.base(projectId)}/releases/${releaseId}/sprints/generate`,
      { durationDays },
    );
  }

  update(projectId: number, id: number, request: SprintRequest): Observable<Sprint> {
    return this.http.put<Sprint>(`${this.base(projectId)}/sprints/${id}`, request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/sprints/${id}`);
  }

  activate(projectId: number, id: number): Observable<Sprint> {
    return this.http.post<Sprint>(`${this.base(projectId)}/sprints/${id}/activate`, null);
  }

  close(projectId: number, id: number): Observable<Sprint> {
    return this.http.post<Sprint>(`${this.base(projectId)}/sprints/${id}/close`, null);
  }

  reopen(projectId: number, id: number): Observable<Sprint> {
    return this.http.post<Sprint>(`${this.base(projectId)}/sprints/${id}/reopen`, null);
  }

  /** Plans the top-ranked estimated stories up to the planned velocity; returns the stories planned. */
  autoPlan(projectId: number, id: number, plannedVelocity: number): Observable<Story[]> {
    return this.http.post<Story[]>(`${this.base(projectId)}/sprints/${id}/auto-plan`, {
      plannedVelocity,
    });
  }

  /** Sends every unfinished story of the sprint back to the backlog; returns those stories. */
  unplanAll(projectId: number, id: number): Observable<Story[]> {
    return this.http.post<Story[]>(`${this.base(projectId)}/sprints/${id}/unplan-all`, null);
  }
}
