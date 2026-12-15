// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AttachmentApi } from './attachment-api';

describe('AttachmentApi', () => {
  let api: AttachmentApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AttachmentApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the attachments of each kind of item', () => {
    const paths = {
      STORY: 'stories',
      TASK: 'tasks',
      FEATURE: 'features',
      RELEASE: 'releases',
      SPRINT: 'sprints',
    } as const;
    for (const [type, segment] of Object.entries(paths)) {
      api.list(5, { type: type as keyof typeof paths, id: 9 }).subscribe();
      const list = http.expectOne(`/api/v1/projects/5/${segment}/9/attachments`);
      expect(list.request.method).toBe('GET');
      list.flush([]);
    }
  });

  it('sends the file as the multipart part "file" and deletes by id', () => {
    const file = new File(['abc'], 'mockup.pdf', { type: 'application/pdf' });
    api.add(5, { type: 'TASK', id: 3 }, file).subscribe();
    const add = http.expectOne('/api/v1/projects/5/tasks/3/attachments');
    expect(add.request.method).toBe('POST');
    expect((add.request.body as FormData).get('file')).toBe(file);
    add.flush({});

    api.delete(5, 12).subscribe();
    const remove = http.expectOne('/api/v1/projects/5/attachments/12');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });
});
