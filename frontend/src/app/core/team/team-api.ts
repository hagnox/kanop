// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Team, TeamRequest, TeamRole } from '../../model/team';

@Service()
export class TeamApi {
  private readonly http = inject(HttpClient);

  /** Teams the caller owns or is Scrum Master of; every team for an administrator. */
  list(): Observable<Team[]> {
    return this.http.get<Team[]>('/api/v1/teams');
  }

  get(id: number): Observable<Team> {
    return this.http.get<Team>(`/api/v1/teams/${id}`);
  }

  create(request: TeamRequest): Observable<Team> {
    return this.http.post<Team>('/api/v1/teams', request);
  }

  update(id: number, request: TeamRequest): Observable<Team> {
    return this.http.put<Team>(`/api/v1/teams/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/teams/${id}`);
  }

  setMemberRole(id: number, userId: number, role: TeamRole): Observable<Team> {
    return this.http.put<Team>(`/api/v1/teams/${id}/members/${userId}`, { role });
  }

  /** Removes the user from the team, so from every project of it; the caller's own id leaves. */
  removeMember(id: number, userId: number): Observable<void> {
    return this.http.delete<void>(`/api/v1/teams/${id}/members/${userId}`);
  }

  changeOwner(id: number, userId: number): Observable<Team> {
    return this.http.put<Team>(`/api/v1/teams/${id}/owner`, { userId });
  }

  /** The full team for its members, the reduced view for other readers of the project. */
  ofProject(projectId: number): Observable<Team> {
    return this.http.get<Team>(`/api/v1/projects/${projectId}/team`);
  }

  changeProjectTeam(projectId: number, teamId: number): Observable<Team> {
    return this.http.put<Team>(`/api/v1/projects/${projectId}/team`, { teamId });
  }
}
