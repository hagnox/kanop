// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Tag, TagRequest, TagUsage } from '../../model/tag';

/**
 * The tag catalogue. A project id addresses the tags of that project (global ones listed too);
 * null addresses the global tags, which administrators manage.
 */
@Service()
export class TagApi {
  private readonly http = inject(HttpClient);

  list(projectId: number, term?: string, includeArchived = false): Observable<Tag[]> {
    let params = new HttpParams();
    if (term) {
      params = params.set('term', term);
    }
    if (includeArchived) {
      params = params.set('includeArchived', true);
    }
    return this.http.get<Tag[]>(`/api/v1/projects/${projectId}/tags`, { params });
  }

  listGlobal(): Observable<Tag[]> {
    return this.http.get<Tag[]>('/api/v1/admin/tags', {
      params: new HttpParams().set('includeArchived', true),
    });
  }

  create(projectId: number | null, request: TagRequest): Observable<Tag> {
    return this.http.post<Tag>(base(projectId), request);
  }

  update(projectId: number | null, id: number, request: TagRequest): Observable<Tag> {
    return this.http.put<Tag>(`${base(projectId)}/${id}`, request);
  }

  delete(projectId: number | null, id: number): Observable<void> {
    return this.http.delete<void>(`${base(projectId)}/${id}`);
  }

  usage(projectId: number | null, id: number): Observable<TagUsage> {
    return this.http.get<TagUsage>(`${base(projectId)}/${id}/usage`);
  }
}

function base(projectId: number | null): string {
  return projectId === null ? '/api/v1/admin/tags' : `/api/v1/projects/${projectId}/tags`;
}
