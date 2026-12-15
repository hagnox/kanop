// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AcceptanceTest, AcceptanceTestRequest, AcceptanceTestState } from '../../model/backlog';

@Service()
export class AcceptanceTestApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, storyId: number, suffix = ''): string {
    return `/api/v1/projects/${projectId}/stories/${storyId}/acceptance-tests${suffix}`;
  }

  list(projectId: number, storyId: number): Observable<AcceptanceTest[]> {
    return this.http.get<AcceptanceTest[]>(this.url(projectId, storyId));
  }

  create(
    projectId: number,
    storyId: number,
    request: AcceptanceTestRequest,
  ): Observable<AcceptanceTest> {
    return this.http.post<AcceptanceTest>(this.url(projectId, storyId), request);
  }

  update(
    projectId: number,
    storyId: number,
    id: number,
    request: AcceptanceTestRequest,
  ): Observable<AcceptanceTest> {
    return this.http.put<AcceptanceTest>(this.url(projectId, storyId, `/${id}`), request);
  }

  delete(projectId: number, storyId: number, id: number): Observable<void> {
    return this.http.delete<void>(this.url(projectId, storyId, `/${id}`));
  }

  setState(
    projectId: number,
    storyId: number,
    id: number,
    state: AcceptanceTestState,
  ): Observable<AcceptanceTest> {
    return this.http.put<AcceptanceTest>(this.url(projectId, storyId, `/${id}/state`), { state });
  }

  rank(projectId: number, storyId: number, id: number, rank: number): Observable<AcceptanceTest[]> {
    return this.http.put<AcceptanceTest[]>(this.url(projectId, storyId, `/${id}/rank`), { rank });
  }
}
