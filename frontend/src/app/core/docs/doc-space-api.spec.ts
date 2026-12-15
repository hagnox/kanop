// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DocApi } from './doc-api';
import { DocSpaceApi } from './doc-space-api';
import { spaceTarget } from './doc-target';

describe('DocSpaceApi', () => {
  let api: DocSpaceApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(DocSpaceApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates, renames and deletes spaces', () => {
    api.list().subscribe();
    expect(http.expectOne('/api/v1/doc-spaces').request.method).toBe('GET');

    api.create({ key: 'HB', name: 'Handbook' }).subscribe();
    const create = http.expectOne('/api/v1/doc-spaces');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ key: 'HB', name: 'Handbook' });

    api.rename(3, 'Guide').subscribe();
    const rename = http.expectOne('/api/v1/doc-spaces/3');
    expect(rename.request.method).toBe('PUT');
    expect(rename.request.body).toEqual({ name: 'Guide' });

    api.delete(3).subscribe();
    expect(http.expectOne('/api/v1/doc-spaces/3').request.method).toBe('DELETE');
  });

  it('lists, sets and removes members', () => {
    api.members(3).subscribe();
    expect(http.expectOne('/api/v1/doc-spaces/3/members').request.method).toBe('GET');

    api.setMember(3, 8, 'WRITER').subscribe();
    const set = http.expectOne('/api/v1/doc-spaces/3/members/8');
    expect(set.request.method).toBe('PUT');
    expect(set.request.body).toEqual({ role: 'WRITER' });

    api.removeMember(3, 8).subscribe();
    expect(http.expectOne('/api/v1/doc-spaces/3/members/8').request.method).toBe('DELETE');
  });

  it('sends the page requests of a space under the space', () => {
    const docs = TestBed.inject(DocApi);
    docs.listPages(spaceTarget(3)).subscribe();
    http.expectOne('/api/v1/doc-spaces/3/pages');
    docs.getPage(spaceTarget(3), 8).subscribe();
    http.expectOne('/api/v1/doc-spaces/3/pages/8');
    docs.resolveReferences(spaceTarget(3), ['HB-D1']).subscribe();
    http.expectOne('/api/v1/doc-spaces/3/references/resolve');
  });
});
