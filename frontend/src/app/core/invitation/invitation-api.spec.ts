// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InvitationApi } from './invitation-api';

describe('InvitationApi', () => {
  let api: InvitationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(InvitationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, sends and revokes the invitations of a project, a team or a portfolio', () => {
    api.list('project', 5).subscribe();
    http.expectOne({ method: 'GET', url: '/api/v1/projects/5/invitations' }).flush([]);
    api.invite('team', 7, 'guest@example.org', 'TEAM_MEMBER').subscribe();
    const post = http.expectOne({ method: 'POST', url: '/api/v1/teams/7/invitations' });
    expect(post.request.body).toEqual({ email: 'guest@example.org', role: 'TEAM_MEMBER' });
    post.flush({});
    api.revoke('project', 5, 3).subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/v1/projects/5/invitations/3' }).flush(null);
    api.list('portfolio', 9).subscribe();
    http.expectOne({ method: 'GET', url: '/api/v1/portfolios/9/invitations' }).flush([]);
  });

  it('reads an invitation link without being signed in', () => {
    api.preview('secret').subscribe();
    const post = http.expectOne({ method: 'POST', url: '/api/v1/auth/invitation' });
    expect(post.request.body).toEqual({ token: 'secret' });
    post.flush({});
  });
});
