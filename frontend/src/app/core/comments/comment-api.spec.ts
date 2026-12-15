// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CommentApi } from './comment-api';

describe('CommentApi', () => {
  let api: CommentApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CommentApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists and creates under each target type', () => {
    api.list(5, { type: 'STORY', id: 10 }).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/10/comments').request.method).toBe('GET');
    api.list(5, { type: 'TASK', id: 11 }).subscribe();
    expect(http.expectOne('/api/v1/projects/5/tasks/11/comments').request.method).toBe('GET');
    api.create(5, { type: 'FEATURE', id: 12 }, { body: 'Hi' }).subscribe();
    const create = http.expectOne('/api/v1/projects/5/features/12/comments');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ body: 'Hi' });
    api.list(5, { type: 'DOC_PAGE', id: 13 }).subscribe();
    expect(http.expectOne('/api/v1/projects/5/doc-pages/13/comments').request.method).toBe('GET');
  });

  it('updates and deletes by comment id', () => {
    api.update(5, 7, { body: 'Edited' }).subscribe();
    const update = http.expectOne('/api/v1/projects/5/comments/7');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ body: 'Edited' });
    api.delete(5, 7).subscribe();
    expect(http.expectOne('/api/v1/projects/5/comments/7').request.method).toBe('DELETE');
  });

  it('reaches the comments of a documentation space page under the space', () => {
    api.list({ space: 3 }, { type: 'DOC_PAGE', id: 13 }).subscribe();
    expect(http.expectOne('/api/v1/doc-spaces/3/doc-pages/13/comments').request.method).toBe('GET');
    api.delete({ space: 3 }, 7).subscribe();
    expect(http.expectOne('/api/v1/doc-spaces/3/comments/7').request.method).toBe('DELETE');
  });
});
