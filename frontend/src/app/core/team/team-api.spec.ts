// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TeamApi } from './team-api';

describe('TeamApi', () => {
  let api: TeamApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(TeamApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, reads, creates, updates and deletes teams', () => {
    api.list().subscribe();
    expect(http.expectOne('/api/v1/teams').request.method).toBe('GET');

    api.get(4).subscribe();
    expect(http.expectOne('/api/v1/teams/4').request.method).toBe('GET');

    const body = { name: 'Core', description: null };
    api.create(body).subscribe();
    const create = http.expectOne('/api/v1/teams');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(body);

    api.update(4, body).subscribe();
    const update = http.expectOne('/api/v1/teams/4');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(body);

    api.delete(4).subscribe();
    expect(http.expectOne('/api/v1/teams/4').request.method).toBe('DELETE');
  });

  it('manages members and the owner', () => {
    api.setMemberRole(4, 7, 'SCRUM_MASTER').subscribe();
    const role = http.expectOne('/api/v1/teams/4/members/7');
    expect(role.request.method).toBe('PUT');
    expect(role.request.body).toEqual({ role: 'SCRUM_MASTER' });

    api.removeMember(4, 7).subscribe();
    expect(http.expectOne('/api/v1/teams/4/members/7').request.method).toBe('DELETE');

    api.changeOwner(4, 7).subscribe();
    const owner = http.expectOne('/api/v1/teams/4/owner');
    expect(owner.request.method).toBe('PUT');
    expect(owner.request.body).toEqual({ userId: 7 });
  });

  it('reads and changes the team of a project', () => {
    api.ofProject(3).subscribe();
    expect(http.expectOne('/api/v1/projects/3/team').request.method).toBe('GET');

    api.changeProjectTeam(3, 4).subscribe();
    const change = http.expectOne('/api/v1/projects/3/team');
    expect(change.request.method).toBe('PUT');
    expect(change.request.body).toEqual({ teamId: 4 });
  });
});
