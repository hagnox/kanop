// SPDX-License-Identifier: AGPL-3.0-only
import type { ProjectRole, ProjectType, UserSummary } from './project';
import type { TeamRole } from './team';

export type ImportSource = 'KANOP' | 'ICESCRUM';

/** A person listed in the imported file, and the Kanop user with the same email when the importer works with them. */
export interface ImportFileUser {
  fileUserId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  teamRole: TeamRole | null;
  projectRoles: ProjectRole[];
  proposedUser: UserSummary | null;
}

export interface ImportCounts {
  releases: number;
  sprints: number;
  features: number;
  actors: number;
  stories: number;
  tasks: number;
  acceptanceTests: number;
  docPages: number;
  comments: number;
  attachments: number;
}

/**
 * An error or a warning of the preview: `text` is the server's English sentence, `code` and `params` let the
 * screen show its own translation.
 */
export interface ImportMessage {
  code: string;
  params: Record<string, string | number>;
  text: string;
}

/** What an uploaded file holds; `users` and `warnings` are empty while `errors` is not. */
export interface ProjectImportPreview {
  importId: string;
  source: ImportSource;
  sourceVersion: string | null;
  /** Null when the file has no project block (the preview then lists errors). */
  project: {
    pkey: string;
    name: string;
    type: ProjectType;
    privateProject: boolean;
    teamName: string | null;
  } | null;
  keyTaken: boolean;
  counts: ImportCounts;
  users: ImportFileUser[];
  warnings: ImportMessage[];
  errors: ImportMessage[];
}

export interface ImportUserMapping {
  fileUserId: number;
  userId: number | null;
}

export interface ProjectImportRequest {
  pkey: string;
  name: string;
  teamId?: number;
  users: ImportUserMapping[];
}
