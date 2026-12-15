// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import { DocBacklink, DocPageCodeLink, DocReference } from '../../model/doc';

/**
 * Answers the citing pages requests of the story, task and feature details; a details panel that
 * changed item or closed has cancelled its own.
 */
export function flushDocBacklinks(http: HttpTestingController, pages: DocBacklink[] = []): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/doc-pages'))
    .filter((request) => !request.cancelled)
    .forEach((request) => request.flush(pages));
}

/** A cited story of a Scrum project; `patch` gives the other kinds and the task fields. */
export function docReference(patch: Partial<DocReference> = {}): DocReference {
  return {
    reference: 'KAN-12',
    type: 'STORY',
    id: 7,
    projectId: 5,
    name: 'Login',
    state: 'TODO',
    projectType: 'SCRUM',
    storyId: null,
    storyState: null,
    sprintId: null,
    ...patch,
  };
}

/** Answers the code link requests of the open doc pages: pages linked to no code. */
export function flushDocCodeLinks(http: HttpTestingController): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/code-link'))
    .filter((request) => !request.cancelled)
    .forEach((request) => {
      const pageId = Number(/\/pages\/(\d+)\/code-link$/.exec(request.request.url)?.[1]);
      request.flush({
        pageId,
        repositoryId: null,
        repositoryPath: null,
        repositoryWebUrl: null,
        paths: [],
        toReview: false,
        reviews: [],
        updatedAt: null,
        updatedBy: null,
      } satisfies DocPageCodeLink);
    });
}
