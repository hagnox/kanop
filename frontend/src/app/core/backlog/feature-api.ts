// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Feature, FeatureRequest } from '../../model/backlog';

@Service()
export class FeatureApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, suffix = ''): string {
    return `/api/v1/projects/${projectId}/features${suffix}`;
  }

  list(projectId: number): Observable<Feature[]> {
    return this.http.get<Feature[]>(this.url(projectId));
  }

  get(projectId: number, id: number): Observable<Feature> {
    return this.http.get<Feature>(this.url(projectId, `/${id}`));
  }

  create(projectId: number, request: FeatureRequest): Observable<Feature> {
    return this.http.post<Feature>(this.url(projectId), request);
  }

  update(projectId: number, id: number, request: FeatureRequest): Observable<Feature> {
    return this.http.put<Feature>(this.url(projectId, `/${id}`), request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(this.url(projectId, `/${id}`));
  }

  rank(projectId: number, id: number, rank: number): Observable<Feature[]> {
    return this.http.put<Feature[]>(this.url(projectId, `/${id}/rank`), { rank });
  }

  done(projectId: number, id: number): Observable<Feature> {
    return this.http.post<Feature>(this.url(projectId, `/${id}/done`), null);
  }

  reopen(projectId: number, id: number): Observable<Feature> {
    return this.http.post<Feature>(this.url(projectId, `/${id}/reopen`), null);
  }
}
