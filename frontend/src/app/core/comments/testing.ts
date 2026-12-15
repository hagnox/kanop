// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import { Comment } from '../../model/comment';

/** Answers the comment list requests of the drawers and dialogs that embed a comment thread. */
export function flushComments(http: HttpTestingController, comments: Comment[] = []): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/comments'))
    .forEach((request) => request.flush(comments));
}
