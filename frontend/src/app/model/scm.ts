// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

export type ScmType = 'GITHUB' | 'GITLAB' | 'GITEA' | 'FORGEJO' | 'BITBUCKET_CLOUD';
export const SCM_TYPES: readonly ScmType[] = [
  'GITHUB',
  'GITLAB',
  'GITEA',
  'FORGEJO',
  'BITBUCKET_CLOUD',
];

export const FORGE_ICON: Record<ScmType, string> = {
  GITHUB: '@tui.github',
  GITLAB: '@tui.git-fork',
  GITEA: '@tui.coffee',
  FORGEJO: '@tui.git-graph',
  BITBUCKET_CLOUD: '@tui.cloud',
};

/**
 * Web root of each forge's public instance: the base URL when the field is left empty. Null for the
 * self-hosted forges, whose connections must give their server.
 */
export const PUBLIC_FORGE_URL: Record<ScmType, string | null> = {
  GITHUB: 'https://github.com',
  GITLAB: 'https://gitlab.com',
  GITEA: null,
  FORGEJO: null,
  BITBUCKET_CLOUD: 'https://bitbucket.org',
};

export const SCM_LIMITS = {
  name: 100,
  baseUrl: 500,
  credential: 2000,
  webhookSecretMin: 16,
  webhookSecretMax: 500,
  path: 500,
  prefix: 20,
  pattern: 50,
  keyword: 30,
  keywords: 30,
  branchTemplate: 100,
  releaseTagPattern: 100,
} as const;

/** A GitHub, Gitea or Forgejo login, a GitLab username or a Bitbucket Cloud account id, as the server accepts it. */
export const FORGE_LOGIN_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/;
export const FORGE_LOGIN_MAX = 100;

/** The caller's own account on a connection; it attributes links only once confirmed. */
export interface ForgeAccount {
  id: number;
  login: string;
  confirmed: boolean;
  confirmedAt: string | null;
}

/** A forge connection of one of the caller's projects, with the caller's account on it. */
export interface MyForgeAccount {
  connectionId: number;
  connectionName: string;
  forge: ScmType;
  projectId: number;
  projectKey: string;
  projectName: string;
  account: ForgeAccount | null;
}

/** An account a member linked on a connection, as the Product Owner and the Scrum Master see it. */
export interface ConnectionAccount {
  id: number;
  user: UserSummary;
  login: string;
  confirmed: boolean;
  confirmedAt: string | null;
  confirmedBy: UserSummary | null;
}

/** Never carries a secret: only whether one is stored. */
export interface ScmConnection {
  id: number;
  type: ScmType;
  name: string;
  baseUrl: string;
  webhookUrl: string;
  hasApiCredential: boolean;
  hasWebhookSecret: boolean;
  /** Only in the answer to an update: the new base URL deleted a stored secret not given again. */
  secretsCleared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateScmConnectionRequest {
  type: ScmType;
  name: string;
  /** Null: the forge's public instance. */
  baseUrl: string | null;
  apiCredential: string | null;
  webhookSecret: string;
}

export interface UpdateScmConnectionRequest {
  name: string;
  baseUrl: string | null;
  /** Null keeps the stored credential, an empty string removes it. */
  apiCredential: string | null;
  /** Null keeps the stored secret (it cannot be removed). */
  webhookSecret: string | null;
}

export interface ScmRepository {
  id: number;
  connectionId: number;
  connectionName: string;
  type: ScmType;
  fullPath: string;
  externalId: string | null;
  defaultBranch: string | null;
  webUrl: string | null;
  createdAt: string;
  /** Who turned the issue sync on and when; null while it is off. */
  issueSync: IssueSync | null;
}

export interface IssueSync {
  by: UserSummary;
  since: string;
}

/** Forges whose issue webhooks the issue sync reads. */
export const ISSUE_SYNC_FORGES: readonly ScmType[] = ['GITHUB', 'GITLAB', 'GITEA', 'FORGEJO'];

/** Forges whose merged requests list their changed files, which flag doc pages to review. */
export const CHANGED_FILES_FORGES: readonly ScmType[] = ['GITHUB', 'GITLAB', 'GITEA', 'FORGEJO'];

export interface LinkRepositoryRequest {
  connectionId: number;
  fullPath: string;
}

export interface ScmSettings {
  /** Null: the project key. */
  prefix: string | null;
  effectivePrefix: string;
  storyPattern: string;
  taskPattern: string;
  closingKeywords: string[];
  /** Name of the branches created from a story, with `{ref}`, `{uid}` and `{slug}`. */
  branchTemplate: string;
  /** Kanop comments on a pull or merge request when it gets linked to a story. */
  commentOnReviews: boolean;
  /** Name of the tag of a release, with `{version}` once: `v{version}` links tag v1.2.0 to release 1.2.0. */
  releaseTagPattern: string;
}

export interface ScmSettingsRequest {
  prefix: string | null;
  storyPattern: string;
  taskPattern: string;
  closingKeywords: string[];
  branchTemplate: string;
  commentOnReviews: boolean;
  releaseTagPattern: string;
}

/** A Git tag linked to a release because its name matches the release tag pattern. */
export interface ReleaseTag {
  id: number;
  releaseId: number;
  releaseName: string;
  name: string;
  sha: string | null;
  url: string | null;
  repositoryId: number;
  repositoryPath: string;
  forge: ScmType;
  taggedAt: string;
}

export const DEFAULT_RELEASE_TAG_PATTERN = 'v{version}';
export const RELEASE_TAG_VERSION = '{version}';

/** Automatic transitions from forge events, each opted in by the project (all off by default). */
export interface ScmRules {
  /** A created branch starts its story. Kanban only: a Scrum story starts with its sprint. */
  startStoryOnBranch: boolean;
  /** A merged review closes the tasks it refers to. */
  closeTasksOnMerge: boolean;
  /** A closing keyword before a task reference in a commit of the default branch closes the task. */
  closeTaskOnClosingCommit: boolean;
  /** A merged review completes the stories it refers to (Scrum: only when all their tasks are done). */
  closeStoryOnMerge: boolean;
}

export type ScmRule = keyof ScmRules;

/** Rules that never apply to a Scrum project; their stored value is kept for a switch to Kanban. */
export const KANBAN_ONLY_RULES: readonly ScmRule[] = ['startStoryOnBranch'];

/** Display order of the rules: the order of a story's life. */
export const SCM_RULES: readonly ScmRule[] = [
  'startStoryOnBranch',
  'closeTaskOnClosingCommit',
  'closeTasksOnMerge',
  'closeStoryOnMerge',
];

export const DEFAULT_STORY_PATTERN = '{prefix}-{uid}';
export const DEFAULT_TASK_PATTERN = '{prefix}-T{uid}';
export const DEFAULT_BRANCH_TEMPLATE = 'feature/{ref}-{slug}';

export type StoryBranchStatus = 'CREATED' | 'EXISTS' | 'FAILED';

/** Outcome of "Create branches" on one repository; `code` explains a FAILED one. */
export interface StoryBranch {
  repositoryId: number;
  repositoryPath: string;
  branch: string;
  url: string | null;
  status: StoryBranchStatus;
  code: string | null;
}

export type IssueStateFilter = 'OPEN' | 'CLOSED' | 'ALL';
export const ISSUE_STATE_FILTERS: readonly IssueStateFilter[] = ['OPEN', 'CLOSED', 'ALL'];
/** Issues per page of the import dialog (the server allows 1 to 50). */
export const ISSUES_PER_PAGE = 20;
/** At most this many issues per import (server rule). */
export const MAX_ISSUES_PER_IMPORT = 100;

/** The story an issue was imported as. */
export interface ImportedStory {
  id: number;
  uid: number;
  name: string;
}

/** An issue of a linked repository; its texts come from the forge (untrusted, shown as text only). */
export interface ForgeIssue {
  number: number;
  title: string | null;
  state: 'OPEN' | 'CLOSED';
  labels: string[];
  authorName: string | null;
  url: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  /** Set when the issue was already imported in this project. */
  story: ImportedStory | null;
}

/** A page may be short, even empty, while `hasMore` (GitHub lists pull requests among issues). */
export interface ForgeIssuePage {
  items: ForgeIssue[];
  page: number;
  perPage: number;
  hasMore: boolean;
}

export interface IssueQuery {
  state: IssueStateFilter;
  label: string | null;
  page: number;
  /** Default ISSUES_PER_PAGE; the server may answer with smaller pages when the forge's answer is too large. */
  perPage?: number;
}

export type IssueImportStatus = 'IMPORTED' | 'SKIPPED' | 'FAILED';

/** Outcome of one issue; `code` explains a FAILED one, `story` is set unless FAILED. */
export interface IssueImportResult {
  number: number;
  status: IssueImportStatus;
  story: ImportedStory | null;
  code: string | null;
}

/** No ids: the repositories of the story's tasks, else every linked repository. */
export interface CreateBranchesRequest {
  repositoryIds?: number[];
}

/** ISSUE: the forge issue a story was imported from. */
export type DevLinkKind = 'ISSUE' | 'COMMIT' | 'BRANCH' | 'REVIEW';
/** Display order of the groups. */
export const DEV_LINK_KINDS: readonly DevLinkKind[] = ['ISSUE', 'BRANCH', 'REVIEW', 'COMMIT'];
export type DevLinkState = 'ACTIVE' | 'DELETED' | 'OPEN' | 'MERGED' | 'CLOSED';

/** CI result of a commit, the worst first. */
export type CiStatus = 'FAILED' | 'RUNNING' | 'PENDING' | 'CANCELLED' | 'SUCCESS';

/** The worst result among the CI sources of a commit, with the link to that result. */
export interface CiResult {
  status: CiStatus;
  url: string | null;
}

export interface DevLink {
  id: number;
  kind: DevLinkKind;
  externalKey: string;
  title: string | null;
  url: string | null;
  state: DevLinkState;
  authorName: string | null;
  author: UserSummary | null;
  /** False when the author is not matched to a project member (maybe an outside contributor). */
  verified: boolean;
  occurredAt: string;
  storyId: number | null;
  taskId: number | null;
  repositoryId: number;
  repositoryPath: string;
  forge: ScmType;
  /** CI of the commit (of the head commit for a review); null or absent when no CI reported. */
  ci?: CiResult | null;
}
