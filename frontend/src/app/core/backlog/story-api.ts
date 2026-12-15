// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Feature, Story, StoryFilter, StoryRequest } from '../../model/backlog';
import { Task } from '../../model/task';

@Service()
export class StoryApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, suffix = ''): string {
    return `/api/v1/projects/${projectId}/stories${suffix}`;
  }

  list(projectId: number, filter: StoryFilter = {}): Observable<Story[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== null) {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<Story[]>(this.url(projectId), { params });
  }

  get(projectId: number, id: number | string): Observable<Story> {
    return this.http.get<Story>(this.url(projectId, `/${id}`));
  }

  create(projectId: number, request: StoryRequest): Observable<Story> {
    return this.http.post<Story>(this.url(projectId), request);
  }

  update(projectId: number, id: number, request: StoryRequest): Observable<Story> {
    return this.http.put<Story>(this.url(projectId, `/${id}`), request);
  }

  delete(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(this.url(projectId, `/${id}`));
  }

  copy(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/copy`), null);
  }

  split(projectId: number, id: number, names: string[]): Observable<Story[]> {
    return this.http.post<Story[]>(this.url(projectId, `/${id}/split`), { names });
  }

  turnIntoFeature(projectId: number, id: number): Observable<Feature> {
    return this.http.post<Feature>(this.url(projectId, `/${id}/turn-into-feature`), null);
  }

  turnIntoTask(projectId: number, id: number): Observable<Task> {
    return this.http.post<Task>(this.url(projectId, `/${id}/turn-into-task`), null);
  }

  accept(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/accept`), null);
  }

  returnToSandbox(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/return-to-sandbox`), null);
  }

  estimate(projectId: number, id: number, effort: number | null): Observable<Story> {
    return this.http.put<Story>(this.url(projectId, `/${id}/estimate`), { effort });
  }

  rank(projectId: number, id: number, rank: number): Observable<Story[]> {
    return this.http.put<Story[]>(this.url(projectId, `/${id}/rank`), { rank });
  }

  plan(projectId: number, id: number, sprintId: number, rank?: number): Observable<Story> {
    const body = rank === undefined ? { sprintId } : { sprintId, rank };
    return this.http.post<Story>(this.url(projectId, `/${id}/plan`), body);
  }

  shiftToNext(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/shift-to-next`), null);
  }

  unplan(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/unplan`), null);
  }

  done(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/done`), null);
  }

  undone(projectId: number, id: number): Observable<Story> {
    return this.http.post<Story>(this.url(projectId, `/${id}/undone`), null);
  }
}
