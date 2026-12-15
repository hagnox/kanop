// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

/** Readers read, writers also edit the pages, managers also manage the members and the space. */
export type DocSpaceRole = 'READER' | 'WRITER' | 'MANAGER';

export const DOC_SPACE_ROLES: readonly DocSpaceRole[] = ['READER', 'WRITER', 'MANAGER'];

/** A documentation space outside any project; its key shares the project keys' namespace. */
export interface DocSpace {
  id: number;
  key: string;
  name: string;
  /** The caller's role, null for an administrator who is not a member. */
  role: DocSpaceRole | null;
  createdAt: string;
}

export interface DocSpaceMember {
  user: UserSummary;
  role: DocSpaceRole;
}

export interface DocSpaceCreateRequest {
  key: string;
  name: string;
}
