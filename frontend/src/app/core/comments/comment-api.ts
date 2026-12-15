// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Comment, CommentRequest, CommentTarget, CommentTargetType } from '../../model/comment';
import { DocTarget, targetApi } from '../docs/doc-target';

export const TARGET_PATHS: Record<CommentTargetType, string> = {
  STORY: 'stories',
  TASK: 'tasks',
  FEATURE: 'features',
  DOC_PAGE: 'doc-pages',
};

@Service()
export class CommentApi {
  private readonly http = inject(HttpClient);

  /** `owner`: the project of the item, or the documentation space of a space page. */
  private targetUrl(owner: DocTarget, target: CommentTarget): string {
    return `${targetApi(owner)}/${TARGET_PATHS[target.type]}/${target.id}/comments`;
  }

  private commentUrl(owner: DocTarget, id: number): string {
    return `${targetApi(owner)}/comments/${id}`;
  }

  list(owner: DocTarget, target: CommentTarget): Observable<Comment[]> {
    return this.http.get<Comment[]>(this.targetUrl(owner, target));
  }

  create(owner: DocTarget, target: CommentTarget, request: CommentRequest): Observable<Comment> {
    return this.http.post<Comment>(this.targetUrl(owner, target), request);
  }

  update(owner: DocTarget, id: number, request: CommentRequest): Observable<Comment> {
    return this.http.put<Comment>(this.commentUrl(owner, id), request);
  }

  delete(owner: DocTarget, id: number): Observable<void> {
    return this.http.delete<void>(this.commentUrl(owner, id));
  }
}
