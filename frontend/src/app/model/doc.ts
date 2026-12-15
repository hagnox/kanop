// SPDX-License-Identifier: AGPL-3.0-only
import { StoryState } from './backlog';
import { ProjectType, UserSummary } from './project';

/** A page in the tree (`GET /pages`): the list is flat, ordered by parent then rank. */
export interface DocPageNode {
  id: number;
  uid: number;
  /** `<project key>-D<uid>`, e.g. `KAN-D4`. */
  reference: string;
  /** Null for a root page. */
  parentId: number | null;
  rank: number;
  title: string;
  updatedAt: string;
  updatedBy: UserSummary | null;
}

/** A page citing a story, task or feature, possibly in another project. */
export interface DocBacklink extends DocPageNode {
  /** The page's project, needed for its route when it is not the item's project; null in a space. */
  projectId: number | null;
  projectKey: string | null;
  spaceId?: number | null;
  spaceKey?: string | null;
}

export type DocReferenceType = 'STORY' | 'TASK' | 'FEATURE' | 'DOC_PAGE';

/** An item cited in a page body, resolved for the caller; unknown or unreadable ones are left out. */
export interface DocReference {
  reference: string;
  type: DocReferenceType;
  id: number;
  /** Null for a page of a documentation space. */
  projectId: number | null;
  /** The space of a documentation space page. */
  spaceId?: number | null;
  name: string;
  /** The item's state (story or task state), null for features and pages. */
  state: string | null;
  projectType: ProjectType;
  /** Tasks only, as in search results: the screen showing a task depends on its story and sprint. */
  storyId: number | null;
  storyState: StoryState | null;
  sprintId: number | null;
}

export interface DocPage {
  id: number;
  uid: number;
  reference: string;
  parentId: number | null;
  rank: number;
  title: string;
  /** Markdown source; the server never renders it. */
  body: string;
  /** Current version number, sent back as `baseVersion` when saving. */
  version: number;
  createdAt: string;
  createdBy: UserSummary | null;
  updatedAt: string;
  updatedBy: UserSummary | null;
  references: DocReference[];
}

export interface DocPageCreateRequest {
  title: string;
  parentId?: number | null;
  rank?: number;
  body?: string;
}

/** A stale `baseVersion` answers 409 `DOC_PAGE_CONFLICT` with the `currentVersion`. */
export interface DocPageUpdateRequest {
  title: string;
  body: string;
  baseVersion: number;
}

/**
 * A section of a page body: an ATX heading and what follows up to the next heading of its level or above.
 * The text before the first heading is the intro: level 0, empty heading, anchor `intro`.
 */
export interface DocSection {
  /** The heading text, inline Markdown removed. */
  heading: string;
  level: number;
  /** The heading's anchor in the rendered page (its id without the `kn-md-` prefix). */
  anchor: string;
  /** The exact text of the section in the body, heading line and trailing newlines included. */
  text: string;
}

/** A new section, written after the section whose exact text is `after`, or at the end. */
export interface DocSectionAddRequest {
  baseVersion: number;
  /** The whole text of the section it follows, as listed; empty for the end of the page. */
  after: string;
  heading: string;
  level: number;
  text: string;
}

/**
 * Replaces one part of a page body: `original` must occur exactly once in the current body
 * (otherwise 409 `DOC_PAGE_CONFLICT`), so a stale `baseVersion` is fine when someone changed
 * another part.
 */
export interface DocBodyFragmentRequest {
  baseVersion: number;
  original: string;
  replacement: string;
}

export interface DocPageMoveRequest {
  /** Null moves the page to the root. */
  parentId: number | null;
  rank: number;
}

export interface DocPageVersionSummary {
  number: number;
  title: string;
  author: UserSummary | null;
  createdAt: string;
}

export interface DocPageVersion extends DocPageVersionSummary {
  body: string;
}

export type DocDiffLineKind = 'SAME' | 'ADDED' | 'REMOVED' | 'SKIPPED' | 'OMITTED';

/**
 * One line of a version diff; a `SKIPPED` line stands for `count` unchanged lines folded away, an
 * `OMITTED` line ends a diff the server cut at its line limit, `count` lines left out.
 */
export interface DocDiffLine {
  kind: DocDiffLineKind;
  /** Line number in the older version, null for an added or skipped line. */
  oldNumber: number | null;
  /** Line number in the newer version, null for a removed or skipped line. */
  newNumber: number | null;
  text: string;
  /** Number of folded or left out lines on a `SKIPPED` or `OMITTED` line, null otherwise. */
  count: number | null;
}

export interface DocPageDiff {
  from: number;
  to: number;
  titleChanged: boolean;
  lines: DocDiffLine[];
}

export type DocAttachmentKind = 'IMAGE' | 'DRAWIO';

export interface DocAttachment {
  id: number;
  /** The page it is attached to; the project's live events carry the attachments of every page. */
  pageId: number;
  kind: DocAttachmentKind;
  name: string;
  /** Detected by the server from the bytes, never taken from the upload. */
  contentType: string;
  size: number;
  updatedAt: string;
  updatedBy: UserSummary | null;
  contentUrl: string;
}

/** The server's limits on attachments (`DOC_ATTACHMENT_TOO_LARGE`, `DOC_QUOTA_EXCEEDED`). */
export const DOC_ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024;

/** The kinds of item whose citing pages can be listed. */
export type DocBacklinkSource = 'stories' | 'tasks' | 'features';

/** Most references resolved in one `POST /references/resolve` call. */
export const DOC_RESOLVE_MAX = 200;

/** A merged pull or merge request that touched the paths of a page, not yet marked reviewed. */
export interface DocPageReview {
  id: number;
  /** The pull or merge request number on the forge. */
  number: number;
  title: string;
  url: string;
  mergedAt: string;
  flaggedAt: string;
}

/**
 * The repository and path patterns a page documents (`GET /pages/{id}/code-link`). A page without
 * link has `repositoryId` null and empty lists; `toReview` holds while `reviews` is not empty.
 */
export interface DocPageCodeLink {
  pageId: number;
  repositoryId: number | null;
  repositoryPath: string | null;
  repositoryWebUrl: string | null;
  paths: string[];
  toReview: boolean;
  /** Oldest first. */
  reviews: DocPageReview[];
  updatedAt: string | null;
  updatedBy: UserSummary | null;
}

/** Paths are relative to the repository root: a file, a folder, or a pattern with `*`, `**`, `?`. */
export interface DocPageCodeLinkRequest {
  repositoryId: number;
  paths: string[];
}

/** Backend limits of a code link (`SetDocPageCodeLinkRequest`). */
export const DOC_CODE_LINK_MAX_PATHS = 20;
export const DOC_CODE_LINK_MAX_PATH_LENGTH = 500;

/** A page with merged changes to review (`GET /docs/reviews`), ordered by page uid. */
export interface DocPageToReview {
  pageId: number;
  uid: number;
  reference: string;
  title: string;
  repositoryId: number;
  repositoryPath: string;
  repositoryWebUrl: string | null;
  reviews: DocPageReview[];
}
