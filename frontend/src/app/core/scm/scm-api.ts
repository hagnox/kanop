// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateBranchesRequest,
  CreateScmConnectionRequest,
  DevLink,
  LinkRepositoryRequest,
  ScmConnection,
  ReleaseTag,
  ScmRepository,
  ScmRules,
  ScmSettings,
  ScmSettingsRequest,
  StoryBranch,
  UpdateScmConnectionRequest,
} from '../../model/scm';

/**
 * Forge integration: connections, linked repositories, reference settings, automatic transition rules
 * and development links.
 */
@Service()
export class ScmApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `/api/v1/projects/${projectId}/scm`;
  }

  connections(projectId: number): Observable<ScmConnection[]> {
    return this.http.get<ScmConnection[]>(`${this.base(projectId)}/connections`);
  }

  createConnection(
    projectId: number,
    request: CreateScmConnectionRequest,
  ): Observable<ScmConnection> {
    return this.http.post<ScmConnection>(`${this.base(projectId)}/connections`, request);
  }

  updateConnection(
    projectId: number,
    id: number,
    request: UpdateScmConnectionRequest,
  ): Observable<ScmConnection> {
    return this.http.put<ScmConnection>(`${this.base(projectId)}/connections/${id}`, request);
  }

  deleteConnection(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/connections/${id}`);
  }

  repositories(projectId: number): Observable<ScmRepository[]> {
    return this.http.get<ScmRepository[]>(`${this.base(projectId)}/repositories`);
  }

  linkRepository(projectId: number, request: LinkRepositoryRequest): Observable<ScmRepository> {
    return this.http.post<ScmRepository>(`${this.base(projectId)}/repositories`, request);
  }

  unlinkRepository(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/repositories/${id}`);
  }

  startIssueSync(projectId: number, id: number): Observable<ScmRepository> {
    return this.http.put<ScmRepository>(
      `${this.base(projectId)}/repositories/${id}/issue-sync`,
      null,
    );
  }

  stopIssueSync(projectId: number, id: number): Observable<ScmRepository> {
    return this.http.delete<ScmRepository>(`${this.base(projectId)}/repositories/${id}/issue-sync`);
  }

  settings(projectId: number): Observable<ScmSettings> {
    return this.http.get<ScmSettings>(`${this.base(projectId)}/settings`);
  }

  updateSettings(projectId: number, request: ScmSettingsRequest): Observable<ScmSettings> {
    return this.http.put<ScmSettings>(`${this.base(projectId)}/settings`, request);
  }

  rules(projectId: number): Observable<ScmRules> {
    return this.http.get<ScmRules>(`${this.base(projectId)}/rules`);
  }

  /** Partial: an absent rule keeps its value. */
  updateRules(projectId: number, request: Partial<ScmRules>): Observable<ScmRules> {
    return this.http.put<ScmRules>(`${this.base(projectId)}/rules`, request);
  }

  /** Tags linked to the releases of the project, or to one release (project members). */
  releaseTags(projectId: number, releaseId?: number): Observable<ReleaseTag[]> {
    return this.http.get<ReleaseTag[]>(`${this.base(projectId)}/release-tags`, {
      params: releaseId === undefined ? {} : { releaseId },
    });
  }

  storyDevLinks(projectId: number, storyId: number): Observable<DevLink[]> {
    return this.http.get<DevLink[]>(`${this.base(projectId)}/stories/${storyId}/dev-links`);
  }

  taskDevLinks(projectId: number, taskId: number): Observable<DevLink[]> {
    return this.http.get<DevLink[]>(`${this.base(projectId)}/tasks/${taskId}/dev-links`);
  }

  /** One result per repository, in the order of the repository list; under the story, not `/scm`. */
  createStoryBranches(
    projectId: number,
    storyId: number,
    request: CreateBranchesRequest = {},
  ): Observable<StoryBranch[]> {
    return this.http.post<StoryBranch[]>(
      `/api/v1/projects/${projectId}/stories/${storyId}/scm/branches`,
      request,
    );
  }
}
