// SPDX-License-Identifier: AGPL-3.0-only
import { HttpTestingController } from '@angular/common/http/testing';
import {
  ConnectionAccount,
  DevLink,
  ForgeIssue,
  MyForgeAccount,
  ReleaseTag,
  ScmConnection,
  ScmRepository,
  ScmRules,
  ScmSettings,
  StoryBranch,
} from '../../model/scm';

export function connection(overrides: Partial<ScmConnection> = {}): ScmConnection {
  return {
    id: 3,
    type: 'GITHUB',
    name: 'Company GitHub',
    baseUrl: 'https://github.com',
    webhookUrl: 'https://kanop.example.org/api/v1/scm/webhooks/3',
    hasApiCredential: true,
    hasWebhookSecret: true,
    secretsCleared: false,
    createdAt: '2026-11-11T10:00:00Z',
    updatedAt: '2026-11-11T10:00:00Z',
    ...overrides,
  };
}

export function myForgeAccount(overrides: Partial<MyForgeAccount> = {}): MyForgeAccount {
  return {
    connectionId: 3,
    connectionName: 'Company GitHub',
    forge: 'GITHUB',
    projectId: 5,
    projectKey: 'KAN',
    projectName: 'Kanop',
    account: null,
    ...overrides,
  };
}

export function connectionAccount(overrides: Partial<ConnectionAccount> = {}): ConnectionAccount {
  return {
    id: 9,
    user: { id: 4, username: 'tm', firstName: 'Tom', lastName: 'Member' },
    login: 'tm-gh',
    confirmed: false,
    confirmedAt: null,
    confirmedBy: null,
    ...overrides,
  };
}

export function repository(overrides: Partial<ScmRepository> = {}): ScmRepository {
  return {
    id: 8,
    connectionId: 3,
    connectionName: 'Company GitHub',
    type: 'GITHUB',
    fullPath: 'acme/kanop',
    externalId: '123',
    defaultBranch: 'main',
    webUrl: 'https://github.com/acme/kanop',
    createdAt: '2026-11-11T10:00:00Z',
    issueSync: null,
    ...overrides,
  };
}

export function scmSettings(overrides: Partial<ScmSettings> = {}): ScmSettings {
  return {
    prefix: null,
    effectivePrefix: 'KAN',
    storyPattern: '{prefix}-{uid}',
    taskPattern: '{prefix}-T{uid}',
    closingKeywords: ['fixes', 'closes'],
    branchTemplate: 'feature/{ref}-{slug}',
    commentOnReviews: false,
    releaseTagPattern: 'v{version}',
    ...overrides,
  };
}

export function scmRules(overrides: Partial<ScmRules> = {}): ScmRules {
  return {
    startStoryOnBranch: false,
    closeTasksOnMerge: false,
    closeTaskOnClosingCommit: false,
    closeStoryOnMerge: false,
    ...overrides,
  };
}

export function releaseTag(overrides: Partial<ReleaseTag> = {}): ReleaseTag {
  return {
    id: 1,
    releaseId: 3,
    releaseName: '1.2.0',
    name: 'v1.2.0',
    sha: 'a1b2c3d4e5f6a7b8',
    url: 'https://github.com/acme/kanop/releases/tag/v1.2.0',
    repositoryId: 8,
    repositoryPath: 'acme/kanop',
    forge: 'GITHUB',
    taggedAt: '2026-11-17T10:00:00Z',
    ...overrides,
  };
}

export function devLink(overrides: Partial<DevLink> = {}): DevLink {
  return {
    id: 1,
    kind: 'COMMIT',
    externalKey: 'a1b2c3d4e5f6a7b8',
    title: 'KAN-42 Add the login form',
    url: 'https://github.com/acme/kanop/commit/a1b2c3d4e5f6a7b8',
    state: 'ACTIVE',
    authorName: 'Jane Doe',
    author: null,
    verified: false,
    occurredAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    storyId: 10,
    taskId: null,
    repositoryId: 8,
    repositoryPath: 'acme/kanop',
    forge: 'GITHUB',
    ...overrides,
  };
}

export function storyBranch(overrides: Partial<StoryBranch> = {}): StoryBranch {
  return {
    repositoryId: 8,
    repositoryPath: 'acme/kanop',
    branch: 'feature/KAN-42-add-the-login-form',
    url: 'https://github.com/acme/kanop/tree/feature/KAN-42-add-the-login-form',
    status: 'CREATED',
    code: null,
    ...overrides,
  };
}

export function forgeIssue(overrides: Partial<ForgeIssue> = {}): ForgeIssue {
  return {
    number: 12,
    title: 'Crash on login',
    state: 'OPEN',
    labels: ['bug'],
    authorName: 'octocat',
    url: 'https://github.com/acme/kanop/issues/12',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-02T10:00:00Z',
    story: null,
    ...overrides,
  };
}

/** Answers the linked-repository requests of the panels rendered in a test. */
/** Answers the release tag requests of an open release details panel. */
export function flushReleaseTags(http: HttpTestingController, tags: ReleaseTag[] = []): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/scm/release-tags'))
    .forEach((request) => request.flush(tags));
}

export function flushRepositories(
  http: HttpTestingController,
  repositories: ScmRepository[] = [],
): void {
  http
    .match((request) => request.method === 'GET' && request.url.endsWith('/scm/repositories'))
    .forEach((request) => request.flush(repositories));
}
