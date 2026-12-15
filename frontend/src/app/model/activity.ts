// SPDX-License-Identifier: AGPL-3.0-only
import { CommentTargetType } from './comment';
import { UserSummary } from './project';

export type ActivityCode = 'CREATED' | 'UPDATED' | 'STATE' | 'COMMENTED' | 'DELETED';

/** Why a state changed when it was not a move by hand. */
export type ActivityCauseKind =
  | 'SPRINT_STARTED'
  | 'SPRINT_CLOSED'
  | 'SPRINT_DELETED'
  | 'RELEASE_DELETED'
  | 'FORGE_BRANCH_CREATED'
  | 'FORGE_REVIEW_MERGED'
  | 'FORGE_CLOSING_COMMIT';

export interface ActivityCause {
  kind: ActivityCauseKind;
  /** Sprint number, release name, or repository path and branch, review (#12) or commit (short sha). */
  label: string;
}

/** Backend `ChangeSource`: where a change came from when the user did not make it directly. */
export type ChangeSource = 'ASSISTANT';

export interface Activity {
  id: number;
  code: ActivityCode;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  user: UserSummary | null;
  createdAt: string;
  /** The item the activity is about (story, task, feature). */
  targetType: CommentTargetType;
  targetId: number;
  /** Absent in older answers. */
  cause?: ActivityCause | null;
  /** `ASSISTANT` when the user confirmed the change in the assistant; absent in older answers. */
  source?: ChangeSource | null;
}

/** Header notification: a story activity by another user in one of the user's projects. */
export interface UserActivity {
  id: number;
  code: ActivityCode;
  newValue: string | null;
  user: UserSummary | null;
  createdAt: string;
  unread: boolean;
  projectId: number;
  projectPkey: string;
  projectName: string;
  storyId: number;
  storyUid: number;
  storyName: string;
}

export interface ProjectActivities {
  projectId: number;
  projectPkey: string;
  projectName: string;
  activities: UserActivity[];
}
