// SPDX-License-Identifier: AGPL-3.0-only
import { DocSpace, DocSpaceMember, DocSpaceRole } from '../../model/doc-space';
import { User } from '../../model/user';

export function docSpace(patch: Partial<DocSpace> = {}): DocSpace {
  return {
    id: 3,
    key: 'HB',
    name: 'Handbook',
    role: 'WRITER',
    createdAt: '2026-12-01T10:00:00Z',
    ...patch,
  };
}

export function spaceMember(id: number, username: string, role: DocSpaceRole): DocSpaceMember {
  return { user: { id, username, firstName: username, lastName: 'Doe' }, role };
}

export function signedIn(patch: Partial<User> = {}): User {
  return {
    id: 1,
    username: 'alice',
    email: 'alice@example.test',
    firstName: 'Alice',
    lastName: 'Doe',
    admin: false,
    ...patch,
  };
}
