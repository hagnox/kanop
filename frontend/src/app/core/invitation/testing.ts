// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import { Invitation } from '../../model/invitation';

/** Answers the invitation lists a page with the invitations panel loads, for specs that do not look at them. */
export function flushInvitations(
  http: HttpTestingController,
  invitations: Invitation[] = [],
): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/invitations'))
    .forEach((request) => request.flush(invitations));
}
