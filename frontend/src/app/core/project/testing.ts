// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import { Member } from '../../model/project';

/** Answers the project member reads of the filters rendered in a test. */
export function flushMembers(http: HttpTestingController, members: Member[] = []): void {
  http
    .match((request) => request.method === 'GET' && /\/projects\/\d+\/members$/.test(request.url))
    .filter((request) => !request.cancelled)
    .forEach((request) => request.flush(members));
}
