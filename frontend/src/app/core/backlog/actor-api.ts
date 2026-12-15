// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Actor, ActorRequest } from '../../model/actor';

@Service()
export class ActorApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, suffix = ''): string {
    return `/api/v1/projects/${projectId}/actors${suffix}`;
  }

  list(projectId: number): Observable<Actor[]> {
    return this.http.get<Actor[]>(this.url(projectId));
  }

  create(projectId: number, request: ActorRequest): Observable<Actor> {
    return this.http.post<Actor>(this.url(projectId), request);
  }

  update(projectId: number, id: number, request: ActorRequest): Observable<Actor> {
    return this.http.put<Actor>(this.url(projectId, `/${id}`), request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(this.url(projectId, `/${id}`));
  }
}
