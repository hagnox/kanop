// SPDX-License-Identifier: AGPL-3.0-only
import { Provider } from '@angular/core';
import { DocContainer } from '../../../core/docs/doc-container';
import { DocPage, DocPageCodeLink, DocPageNode, DocPageReview } from '../../../model/doc';
import { Project } from '../../../model/project';
import { DrawioEditor } from './doc-page/doc-diagram-button/drawio-editor';
import { ProjectDocContainer } from './project-doc-container';

export function docNode(patch: Partial<DocPageNode> & Pick<DocPageNode, 'id'>): DocPageNode {
  return {
    uid: patch.id,
    reference: `KAN-D${patch.uid ?? patch.id}`,
    parentId: null,
    rank: 1,
    title: `Page ${patch.id}`,
    updatedAt: '2026-11-20T10:00:00Z',
    updatedBy: null,
    ...patch,
  };
}

export function docPage(patch: Partial<DocPage> & Pick<DocPage, 'id'>): DocPage {
  return {
    ...docNode(patch),
    body: '',
    version: 1,
    createdAt: '2026-11-20T10:00:00Z',
    createdBy: null,
    references: [],
    ...patch,
  };
}

/**
 * Pages of the specs: Guide (1) holds Install (2) and Usage (3), Usage holds Tips (4); Notes (5)
 * is a second root.
 */
export const SAMPLE_PAGES: readonly DocPageNode[] = [
  docNode({ id: 1, title: 'Guide', rank: 1 }),
  docNode({ id: 2, title: 'Install', parentId: 1, rank: 1 }),
  docNode({ id: 3, title: 'Usage', parentId: 1, rank: 2 }),
  docNode({ id: 4, title: 'Tips', parentId: 3, rank: 1 }),
  docNode({ id: 5, title: 'Notes', rank: 2 }),
];

export function docsProject(patch: Partial<Project> = {}): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: ['TEAM_MEMBER'],
    owned: false,
    team: { id: 1, name: 'Team' },
    ...patch,
  };
}

/** A merged pull request the page is to be reviewed for. */
export function docReview(patch: Partial<DocPageReview> = {}): DocPageReview {
  return {
    id: 7,
    number: 128,
    title: 'Rotate the signing keys',
    url: 'https://forge.example/acme/kanop/pull/128',
    mergedAt: '2026-12-02T10:00:00Z',
    flaggedAt: '2026-12-02T10:01:00Z',
    ...patch,
  };
}

/** The code link of page 2: acme/kanop, `src/auth/**`, the given reviews pending. */
export function docCodeLink(
  reviews: DocPageReview[] = [],
  patch: Partial<DocPageCodeLink> = {},
): DocPageCodeLink {
  return {
    pageId: 2,
    repositoryId: 41,
    repositoryPath: 'acme/kanop',
    repositoryWebUrl: 'https://forge.example/acme/kanop',
    paths: ['src/auth/**'],
    toReview: reviews.length > 0,
    reviews,
    updatedAt: '2026-12-01T09:00:00Z',
    updatedBy: null,
    ...patch,
  };
}

/** The docs of the open project, as the project's docs route provides them. */
export function provideProjectDocs(): Provider[] {
  return [{ provide: DocContainer, useClass: ProjectDocContainer }, DrawioEditor];
}
