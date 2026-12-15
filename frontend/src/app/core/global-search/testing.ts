// SPDX-License-Identifier: AGPL-3.0-only
import { SearchHit, SearchItemType, SearchResults } from '../../model/search';

const REFERENCE_LETTER: Record<SearchItemType, string> = {
  STORY: '',
  TASK: 'T',
  FEATURE: 'F',
  DOC_PAGE: 'D',
};

/** Search fixtures for specs only. */
export function searchHit(patch: Partial<SearchHit> = {}): SearchHit {
  const type = patch.type ?? 'STORY';
  const uid = patch.uid ?? 12;
  return {
    type,
    id: 1,
    uid,
    reference: `KAN-${REFERENCE_LETTER[type]}${uid}`,
    name: 'Login page',
    state: type === 'STORY' ? 'ACCEPTED' : type === 'DOC_PAGE' ? null : 'TODO',
    excerpt: null,
    projectId: 1,
    projectKey: 'KAN',
    projectName: 'Kanop',
    projectType: 'SCRUM',
    storyId: null,
    storyState: null,
    sprintId: null,
    tags: [],
    ...patch,
  };
}

export function searchResults(
  stories: SearchHit[] = [],
  tasks: SearchHit[] = [],
  features: SearchHit[] = [],
  more = false,
  pages: SearchHit[] = [],
): SearchResults {
  return {
    stories: { items: stories, more },
    tasks: { items: tasks, more: false },
    features: { items: features, more: false },
    pages: { items: pages, more: false },
  };
}
