// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StoryTemplateApi } from './story-template-api';

describe('StoryTemplateApi', () => {
  let api: StoryTemplateApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5';
  const request = {
    name: 'Feature',
    description: null,
    storyType: null,
    tasks: [{ name: 'Code', description: null, estimation: 2, color: null, repositoryId: null }],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(StoryTemplateApi);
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
    expectCall('GET', `${base}/story-templates`);
    api.create(5, request).subscribe();
    expectCall('POST', `${base}/story-templates`, request);
    api.update(5, 8, request).subscribe();
    expectCall('PUT', `${base}/story-templates/8`, request);
    api.delete(5, 8).subscribe();
    expectCall('DELETE', `${base}/story-templates/8`);
  });

  it('applies a template to a story', () => {
    api.apply(5, 10, 8).subscribe();
    expectCall('POST', `${base}/stories/10/apply-template`, { templateId: 8 });
  });
});
