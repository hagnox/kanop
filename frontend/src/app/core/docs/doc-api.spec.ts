// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DocApi } from './doc-api';

describe('DocApi', () => {
  let api: DocApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/docs';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(DocApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates and reads pages', () => {
    api.listPages(5).subscribe();
    const list = http.expectOne(`${base}/pages`);
    expect(list.request.method).toBe('GET');
    list.flush([]);

    api.createPage(5, { title: 'Architecture', parentId: 3 }).subscribe();
    const create = http.expectOne(`${base}/pages`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ title: 'Architecture', parentId: 3 });
    create.flush({});

    api.getPage(5, 8).subscribe();
    const get = http.expectOne(`${base}/pages/8`);
    expect(get.request.method).toBe('GET');
    get.flush({});
  });

  it('reads the sections of a page and replaces one part of its body', () => {
    api.listSections(5, 8).subscribe();
    const sections = http.expectOne(`${base}/pages/8/sections`);
    expect(sections.request.method).toBe('GET');
    sections.flush([]);

    const request = { baseVersion: 3, original: '## A\n\nold\n', replacement: '## A\n\nnew\n' };
    api.replaceFragment(5, 8, request).subscribe();
    const patch = http.expectOne(`${base}/pages/8/body`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual(request);
    patch.flush({});
  });

  it('adds a section after another one', () => {
    const request = { baseVersion: 3, after: '## A\n\nold\n', heading: 'B', level: 2, text: '' };
    api.addSection(5, 8, request).subscribe();
    const post = http.expectOne(`${base}/pages/8/sections`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual(request);
    post.flush({});
  });

  it('saves, moves and deletes a page', () => {
    api.updatePage(5, 8, { title: 'T', body: '# T', baseVersion: 2 }).subscribe();
    const update = http.expectOne(`${base}/pages/8`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ title: 'T', body: '# T', baseVersion: 2 });
    update.flush({});

    api.movePage(5, 8, { parentId: null, rank: 0 }).subscribe();
    const move = http.expectOne(`${base}/pages/8/move`);
    expect(move.request.method).toBe('POST');
    expect(move.request.body).toEqual({ parentId: null, rank: 0 });
    move.flush({});

    api.deletePage(5, 8).subscribe();
    expect(http.expectOne(`${base}/pages/8`).request.method).toBe('DELETE');
  });

  it('reads, compares and restores versions', () => {
    api.listVersions(5, 8).subscribe();
    expect(http.expectOne(`${base}/pages/8/versions`).request.method).toBe('GET');

    api.getVersion(5, 8, 3).subscribe();
    expect(http.expectOne(`${base}/pages/8/versions/3`).request.method).toBe('GET');

    api.compareVersions(5, 8, 1, 3).subscribe();
    expect(http.expectOne(`${base}/pages/8/diff?from=1&to=3`).request.method).toBe('GET');

    api.restoreVersion(5, 8, 1, 3).subscribe();
    const restore = http.expectOne(`${base}/pages/8/versions/1/restore`);
    expect(restore.request.method).toBe('POST');
    expect(restore.request.body).toEqual({ baseVersion: 3 });
  });

  it('resolves references and lists the pages citing an item', () => {
    api.resolveReferences(5, ['KAN-12', 'KAN-D4']).subscribe();
    const resolve = http.expectOne(`${base}/references/resolve`);
    expect(resolve.request.method).toBe('POST');
    expect(resolve.request.body).toEqual({ references: ['KAN-12', 'KAN-D4'] });

    api.listBacklinks(5, 'stories', 12).subscribe();
    expect(http.expectOne('/api/v1/projects/5/stories/12/doc-pages').request.method).toBe('GET');
    api.listBacklinks(5, 'tasks', 7).subscribe();
    http.expectOne('/api/v1/projects/5/tasks/7/doc-pages');
    api.listBacklinks(5, 'features', 2).subscribe();
    http.expectOne('/api/v1/projects/5/features/2/doc-pages');
  });

  it('uploads, replaces and deletes attachments as multipart', () => {
    api.listAttachments(5, 8).subscribe();
    expect(http.expectOne(`${base}/pages/8/attachments`).request.method).toBe('GET');

    const file = new Blob(['<svg/>'], { type: 'image/svg+xml' });
    api.addAttachment(5, 8, file, 'DRAWIO', 'flow.drawio.svg').subscribe();
    const add = http.expectOne(`${base}/pages/8/attachments`);
    expect(add.request.method).toBe('POST');
    const added = add.request.body as FormData;
    expect((added.get('file') as File).name).toBe('flow.drawio.svg');
    expect(added.get('kind')).toBe('DRAWIO');

    api.replaceAttachment(5, 21, file).subscribe();
    const replace = http.expectOne(`${base}/attachments/21/content`);
    expect(replace.request.method).toBe('PUT');
    const replaced = replace.request.body as FormData;
    expect(replaced.get('file')).toBeInstanceOf(Blob);
    expect(replaced.has('kind')).toBe(false);

    api.deleteAttachment(5, 21).subscribe();
    expect(http.expectOne(`${base}/attachments/21`).request.method).toBe('DELETE');
  });
});
