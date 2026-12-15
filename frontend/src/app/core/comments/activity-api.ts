// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Activity } from '../../model/activity';
import { CommentTarget } from '../../model/comment';
import { TARGET_PATHS } from './comment-api';

/** History of a story, task or feature (the same items that carry comments). */
@Service()
export class ActivityApi {
  private readonly http = inject(HttpClient);

  list(projectId: number, target: CommentTarget): Observable<Activity[]> {
    return this.http.get<Activity[]>(
      `/api/v1/projects/${projectId}/${TARGET_PATHS[target.type]}/${target.id}/activities`,
    );
  }
}
