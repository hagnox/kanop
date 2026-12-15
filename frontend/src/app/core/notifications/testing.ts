// SPDX-License-Identifier: AGPL-3.0-only
import { UserActivity } from '../../model/activity';

/** A header notification for specs, overridable per field. */
export function userActivity(overrides: Partial<UserActivity> = {}): UserActivity {
  return {
    id: 1,
    code: 'CREATED',
    newValue: null,
    user: { id: 2, username: 'po', firstName: 'Paula', lastName: 'Owner' },
    createdAt: '2026-11-12T10:00:00Z',
    unread: false,
    projectId: 5,
    projectPkey: 'KAN',
    projectName: 'Kanop',
    storyId: 40,
    storyUid: 4,
    storyName: 'Login',
    ...overrides,
  };
}
