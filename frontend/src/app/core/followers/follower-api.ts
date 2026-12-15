// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Followers } from '../../model/follower';

@Service()
export class FollowerApi {
  private readonly http = inject(HttpClient);

  private url(projectId: number, storyId: number): string {
    return `/api/v1/projects/${projectId}/stories/${storyId}`;
  }

  list(projectId: number, storyId: number): Observable<Followers> {
    return this.http.get<Followers>(`${this.url(projectId, storyId)}/followers`);
  }

  follow(projectId: number, storyId: number): Observable<Followers> {
    return this.http.put<Followers>(`${this.url(projectId, storyId)}/follow`, null);
  }

  unfollow(projectId: number, storyId: number): Observable<Followers> {
    return this.http.delete<Followers>(`${this.url(projectId, storyId)}/follow`);
  }
}
