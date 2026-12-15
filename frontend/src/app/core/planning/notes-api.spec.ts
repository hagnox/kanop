// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotesTemplateRequest } from '../../model/notes';
import { NotesApi } from './notes-api';

describe('NotesApi', () => {
  let api: NotesApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5';
  const request: NotesTemplateRequest = {
    name: 'Release notes',
    format: 'MARKDOWN',
    header: '# {release.name}',
    footer: null,
    sections: [
      {
        header: '## Fixes',
        footer: null,
        storyType: 'DEFECT',
        tags: ['ui'],
        lineTemplate: '- {story.ref} {story.name}',
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(NotesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectCall = (method: string, url: string, body?: unknown) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(null);
  };

  it('lists, creates, updates and deletes templates', () => {
    api.list(5).subscribe();
    expectCall('GET', `${base}/notes-templates`);
    api.create(5, request).subscribe();
    expectCall('POST', `${base}/notes-templates`, request);
    api.update(5, 8, request).subscribe();
    expectCall('PUT', `${base}/notes-templates/8`, request);
    api.delete(5, 8).subscribe();
    expectCall('DELETE', `${base}/notes-templates/8`);
  });

  it('generates the notes of a sprint and of a release with the chosen template', () => {
    api.generate(5, { kind: 'sprint', id: 12 }, 8).subscribe();
    expectCall('GET', `${base}/sprints/12/notes?templateId=8`);
    api.generate(5, { kind: 'release', id: 3 }, 9).subscribe();
    expectCall('GET', `${base}/releases/3/notes?templateId=9`);
  });
});
