// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

/** The kinds of work item a file can be attached to. */
export type AttachmentTargetType = 'STORY' | 'TASK' | 'FEATURE' | 'RELEASE' | 'SPRINT';

/** The work item a list of attachments belongs to. */
export interface AttachmentTarget {
  type: AttachmentTargetType;
  id: number;
}

/** A file attached to a work item. `contentType` is read from the bytes by the server. */
export interface ItemAttachment {
  id: number;
  targetType: AttachmentTargetType;
  targetId: number;
  name: string;
  contentType: string;
  /** Bytes. */
  size: number;
  createdAt: string;
  createdBy: UserSummary | null;
  /** Downloads the file; carries the content version. */
  contentUrl: string;
}

/** The server's limit per file (`ATTACHMENT_TOO_LARGE`). */
export const ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024;
