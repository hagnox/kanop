// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import {
  CreateProjectRequest,
  Member,
  Project,
  ProjectRole,
  ProjectScope,
  ProjectSummary,
  UpdateProjectRequest,
  UserSummary,
} from '../../model/project';

@Service()
export class ProjectApi {
  private readonly http = inject(HttpClient);

  list(scope: ProjectScope): Observable<ProjectSummary[]> {
    return this.http.get<ProjectSummary[]>('/api/v1/projects', { params: { scope } });
  }

  /** The projects the user is a member of and the public ones, by name in the given language. */
  readable(lang: string): Observable<ProjectSummary[]> {
    return forkJoin([this.list('mine'), this.list('public')]).pipe(
      map(([mine, open]) => [...mine, ...open].sort((a, b) => a.name.localeCompare(b.name, lang))),
    );
  }

  create(request: CreateProjectRequest): Observable<Project> {
    return this.http.post<Project>('/api/v1/projects', request);
  }

  /** Peetic, a project with content in every state, in the user's language. */
  createSample(): Observable<Project> {
    return this.http.post<Project>('/api/v1/projects/sample', null);
  }

  get(id: number | string): Observable<Project> {
    return this.http.get<Project>(`/api/v1/projects/${id}`);
  }

  update(id: number, request: UpdateProjectRequest): Observable<Project> {
    return this.http.put<Project>(`/api/v1/projects/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/projects/${id}`);
  }

  archive(id: number): Observable<Project> {
    return this.http.post<Project>(`/api/v1/projects/${id}/archive`, null);
  }

  unarchive(id: number): Observable<Project> {
    return this.http.post<Project>(`/api/v1/projects/${id}/unarchive`, null);
  }

  members(id: number): Observable<Member[]> {
    return this.http.get<Member[]>(`/api/v1/projects/${id}/members`);
  }

  setMemberRoles(id: number, userId: number, roles: ProjectRole[]): Observable<Member> {
    return this.http.put<Member>(`/api/v1/projects/${id}/members/${userId}`, { roles });
  }

  removeMember(id: number, userId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/projects/${id}/members/${userId}`);
  }

  searchUsers(query: string): Observable<UserSummary[]> {
    return this.http.get<UserSummary[]>('/api/v1/users', {
      params: new HttpParams().set('query', query),
    });
  }
}
