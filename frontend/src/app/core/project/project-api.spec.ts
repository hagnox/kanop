// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectApi } from './project-api';

describe('ProjectApi', () => {
  let api: ProjectApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProjectApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists projects by scope', () => {
    api.list('public').subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/projects');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('scope')).toBe('public');
    req.flush([]);
  });

  it('creates and updates a project', () => {
    const body = {
      pkey: 'KAN',
      name: 'Kanop',
      description: '',
      startDate: '2026-01-01',
      privateProject: false,
      planningPoker: 'FIBONACCI' as const,
      type: 'KANBAN' as const,
    };
    api.create(body).subscribe();
    const create = http.expectOne('/api/v1/projects');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(body);
    create.flush({});

    api.update(3, { ...body }).subscribe();
    const update = http.expectOne('/api/v1/projects/3');
    expect(update.request.method).toBe('PUT');
    update.flush({});
  });

  it('creates the sample project without a body', () => {
    api.createSample().subscribe();
    const req = http.expectOne('/api/v1/projects/sample');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush({});
  });

  it('archives, unarchives and deletes', () => {
    api.archive(3).subscribe();
    expect(http.expectOne('/api/v1/projects/3/archive').request.method).toBe('POST');
    api.unarchive(3).subscribe();
    expect(http.expectOne('/api/v1/projects/3/unarchive').request.method).toBe('POST');
    api.delete(3).subscribe();
    expect(http.expectOne('/api/v1/projects/3').request.method).toBe('DELETE');
  });

  it('manages members', () => {
    api.members(3).subscribe();
    http.expectOne('/api/v1/projects/3/members').flush([]);
    api.setMemberRoles(3, 7, ['PRODUCT_OWNER', 'SCRUM_MASTER']).subscribe();
    const put = http.expectOne('/api/v1/projects/3/members/7');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ roles: ['PRODUCT_OWNER', 'SCRUM_MASTER'] });
    put.flush({});
    api.removeMember(3, 7).subscribe();
    expect(http.expectOne('/api/v1/projects/3/members/7').request.method).toBe('DELETE');
  });

  it('searches users with the query parameter', () => {
    api.searchUsers('al').subscribe();
    const req = http.expectOne((r) => r.url === '/api/v1/users');
    expect(req.request.params.get('query')).toBe('al');
    req.flush([]);
  });
});
