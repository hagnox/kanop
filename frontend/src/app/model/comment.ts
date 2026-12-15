// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

export type CommentTargetType = 'STORY' | 'TASK' | 'FEATURE' | 'DOC_PAGE';

export interface CommentTarget {
  type: CommentTargetType;
  id: number;
}

export interface Comment {
  id: number;
  targetType: CommentTargetType;
  targetId: number;
  body: string;
  author: UserSummary;
  createdAt: string;
  editedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
}

export interface CommentRequest {
  body: string;
}

export const COMMENT_MAX_LENGTH = 5000;
