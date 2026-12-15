// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Followers } from '../../model/follower';
import { FollowerApi } from './follower-api';

const base = '/api/v1/projects/5/stories/10';
const followers: Followers = {
  count: 1,
  following: true,
  followers: [{ id: 3, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' }],
};

describe('FollowerApi', () => {
  let api: FollowerApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(FollowerApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the followers of a story', () => {
    let result = null as Followers | null;
    api.list(5, 10).subscribe((value) => (result = value));
    const req = http.expectOne(`${base}/followers`);
    expect(req.request.method).toBe('GET');
    req.flush(followers);
    expect(result).toEqual(followers);
  });

  it('follows a story with PUT', () => {
    let result = null as Followers | null;
    api.follow(5, 10).subscribe((value) => (result = value));
    const req = http.expectOne(`${base}/follow`);
    expect(req.request.method).toBe('PUT');
    req.flush(followers);
    expect(result).toEqual(followers);
  });

  it('unfollows a story with DELETE', () => {
    let result = null as Followers | null;
    api.unfollow(5, 10).subscribe((value) => (result = value));
    const req = http.expectOne(`${base}/follow`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ count: 0, following: false, followers: [] });
    expect(result?.count).toBe(0);
  });
});
