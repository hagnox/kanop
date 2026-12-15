// SPDX-License-Identifier: AGPL-3.0-only
import { ParamMap, Params } from '@angular/router';
import { Story, STORY_TYPES, StoryFilters, StoryType } from '../../model/backlog';
import { savedCriteria } from '../../model/saved-filter';
import { matchesMembers } from '../../shared/member-filter/member-filter';

export function filterStories(stories: Story[], pkey: string, filters: StoryFilters): Story[] {
  const text = filters.search.trim().toLowerCase();
  return stories.filter(
    (story) =>
      (filters.featureId === null || story.featureId === filters.featureId) &&
      (filters.type === null || story.type === filters.type) &&
      (!filters.tag ||
        story.tags.some((tag) => tag.toLowerCase() === filters.tag?.toLowerCase())) &&
      matchesMembers(story.creator, filters.creatorIds ?? []) &&
      (!filters.actorId || story.actorIds.includes(filters.actorId)) &&
      (text === '' ||
        story.name.toLowerCase().includes(text) ||
        `${pkey}-${story.uid}`.toLowerCase().includes(text) ||
        text === `#${story.uid}`),
  );
}

/** Whether any criterion of the backlog filter bar is set. */
export function hasStoryFilters(filters: StoryFilters): boolean {
  return (
    filters.search.trim() !== '' ||
    filters.featureId !== null ||
    filters.type !== null ||
    !!filters.tag ||
    (filters.creatorIds ?? []).length > 0 ||
    !!filters.actorId
  );
}

/** The backlog window shown (`?view=`), beside the filters. */
export const BACKLOG_VIEW_PARAM = 'view';

/** The query params written by `storyFilterParams`. */
export const STORY_FILTER_KEYS = ['q', 'feature', 'type', 'tag', 'creators', 'actor'] as const;

/** The criteria of the backlog filter bar as query params (blank ones left out), e.g. for the print page. */
export function storyFilterParams(filters: StoryFilters): Params {
  const criteria = savedCriteria(filters);
  const params: Params = {};
  if (criteria.search !== null) {
    params['q'] = criteria.search;
  }
  if (criteria.featureId !== null) {
    params['feature'] = criteria.featureId;
  }
  if (criteria.storyType !== null) {
    params['type'] = criteria.storyType;
  }
  if (criteria.tag !== null) {
    params['tag'] = criteria.tag;
  }
  if (criteria.creatorIds.length > 0) {
    params['creators'] = criteria.creatorIds.join(',');
  }
  if (criteria.actorId !== null) {
    params['actor'] = criteria.actorId;
  }
  return params;
}

/** The reverse of `storyFilterParams`; anything unreadable is left out. */
export function storyFiltersFromParams(params: ParamMap): StoryFilters {
  const id = (name: string): number | null => {
    const value = Number(params.get(name));
    return Number.isInteger(value) && value > 0 ? value : null;
  };
  const type = params.get('type');
  return {
    search: params.get('q') ?? '',
    featureId: id('feature'),
    type: STORY_TYPES.includes(type as StoryType) ? (type as StoryType) : null,
    tag: params.get('tag'),
    creatorIds: (params.get('creators') ?? '')
      .split(',')
      .map(Number)
      .filter((value) => Number.isInteger(value) && value > 0),
    actorId: id('actor'),
  };
}

/** Query params of a link to the backlog showing every story that matches `filters`. */
export function backlogFilterQuery(filters: Partial<StoryFilters>): Params {
  return {
    [BACKLOG_VIEW_PARAM]: 'all',
    ...storyFilterParams({ search: '', featureId: null, type: null, ...filters }),
  };
}
