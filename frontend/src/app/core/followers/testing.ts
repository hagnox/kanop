// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import { Followers } from '../../model/follower';

/** Answers the follower requests of the story drawers rendered in a test. */
export function flushFollowers(
  http: HttpTestingController,
  followers: Followers = { count: 0, following: false, followers: [] },
): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/followers'))
    .forEach((request) => request.flush(followers));
}
