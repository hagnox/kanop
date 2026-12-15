// SPDX-License-Identifier: AGPL-3.0-only
import { FeatureState, StoryState } from './backlog';
import { ProjectType } from './project';
import { TaskState } from './task';

export type SearchItemType = 'STORY' | 'TASK' | 'FEATURE' | 'DOC_PAGE';

/** Result groups in the order the header lists them. */
export const SEARCH_GROUPS = ['stories', 'tasks', 'features', 'pages'] as const;
export type SearchGroupKey = (typeof SEARCH_GROUPS)[number];

/** The item type each group holds, as the `type` filter of `GET /api/v1/search` names it. */
export const SEARCH_GROUP_TYPES: Record<SearchGroupKey, SearchItemType> = {
  stories: 'STORY',
  tasks: 'TASK',
  features: 'FEATURE',
  pages: 'DOC_PAGE',
};

/** Narrowing of a search: one project, one group, and the page of that group (from 0). */
export interface SearchScope {
  projectId?: number;
  type?: SearchItemType;
  page?: number;
}

/** One item of `GET /api/v1/search` (backend `SearchHitDto`). */
export interface SearchHit {
  type: SearchItemType;
  id: number;
  uid: number;
  /** "KAN-12" for a story, "KAN-T12" for a task, "KAN-F4" for a feature, "KAN-D4" for a page. */
  reference: string;
  /** A page's title. */
  name: string;
  /** Null for a page. */
  state: StoryState | TaskState | FeatureState | null;
  /** Plain text of the description (a page: the body) around the first word found; null when none. */
  excerpt: string | null;
  /** The project fields are null for a page of a documentation space. */
  projectId: number | null;
  projectKey: string | null;
  projectName: string | null;
  projectType: ProjectType;
  /** Tasks only: the page showing a task depends on its story and sprint. */
  storyId: number | null;
  storyState: StoryState | null;
  sprintId: number | null;
  /** Tag names of a story, task or feature; empty for a page. */
  tags: string[];
  spaceId?: number | null;
  spaceKey?: string | null;
  spaceName?: string | null;
}

export interface SearchGroup {
  items: SearchHit[];
  /** Other items matched beyond the limit. */
  more: boolean;
}

export type SearchResults = Record<SearchGroupKey, SearchGroup>;
