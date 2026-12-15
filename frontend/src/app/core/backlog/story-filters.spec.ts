// SPDX-License-Identifier: AGPL-3.0-only
import { convertToParamMap } from '@angular/router';
import { StoryFilters } from '../../model/backlog';
import {
  filterStories,
  hasStoryFilters,
  storyFilterParams,
  storyFiltersFromParams,
} from './story-filters';
import { story } from './testing';

const none: StoryFilters = { search: '', featureId: null, type: null };

describe('story filter params', () => {
  it('writes the set criteria only and reads them back', () => {
    const filters: StoryFilters = {
      search: ' crash ',
      featureId: 3,
      type: 'DEFECT',
      tag: 'java',
      creatorIds: [9, 4],
      actorId: 2,
    };
    const params = storyFilterParams(filters);
    expect(params).toEqual({
      q: 'crash',
      feature: 3,
      type: 'DEFECT',
      tag: 'java',
      creators: '4,9',
      actor: 2,
    });
    expect(storyFiltersFromParams(convertToParamMap(params))).toEqual({
      search: 'crash',
      featureId: 3,
      type: 'DEFECT',
      tag: 'java',
      creatorIds: [4, 9],
      actorId: 2,
    });
    expect(storyFilterParams(none)).toEqual({});
  });

  it('drops what it cannot read', () => {
    const read = storyFiltersFromParams(
      convertToParamMap({ feature: 'x', type: 'EPIC', creators: '1,a,-2', actor: '0' }),
    );
    expect(read).toEqual({
      search: '',
      featureId: null,
      type: null,
      tag: null,
      creatorIds: [1],
      actorId: null,
    });
    expect(hasStoryFilters(read)).toBe(true);
    expect(hasStoryFilters(none)).toBe(false);
  });
});

describe('filterStories', () => {
  const stories = [
    story({ id: 1, uid: 1, name: 'Alpha', featureId: 3, type: 'USER_STORY', effort: 2.5 }),
    story({
      id: 2,
      uid: 12,
      name: 'Beta',
      featureId: null,
      type: 'DEFECT',
      effort: null,
      tags: ['Java'],
    }),
  ];

  it('combines text, feature, type and tag filters', () => {
    const none = { search: '', featureId: null, type: null };
    expect(filterStories(stories, 'KAN', none)).toHaveLength(2);
    expect(filterStories(stories, 'KAN', { ...none, search: ' kan-12 ' })[0].id).toBe(2);
    expect(filterStories(stories, 'KAN', { ...none, search: '#12' }).map((s) => s.id)).toEqual([2]);
    expect(filterStories(stories, 'KAN', { ...none, featureId: 3 })[0].id).toBe(1);
    expect(filterStories(stories, 'KAN', { ...none, type: 'DEFECT' })[0].id).toBe(2);
    expect(filterStories(stories, 'KAN', { ...none, tag: 'JAVA' }).map((s) => s.id)).toEqual([2]);
    expect(
      filterStories(stories, 'KAN', { search: 'alpha', featureId: null, type: 'DEFECT' }),
    ).toEqual([]);
  });

  it('keeps the stories written for the picked actor', () => {
    const none = { search: '', featureId: null, type: null };
    const linked = [story({ id: 1, actorIds: [4, 5] }), story({ id: 2 })];
    expect(filterStories(linked, 'KAN', { ...none, actorId: null })).toHaveLength(2);
    expect(filterStories(linked, 'KAN', { ...none, actorId: 5 }).map((s) => s.id)).toEqual([1]);
  });

  it('keeps the stories of the picked creators', () => {
    const ann = { id: 7, username: 'ann', firstName: 'Ann', lastName: 'Lee' };
    const mixed = [story({ id: 1, creator: ann }), story({ id: 2, creator: null })];
    const none = { search: '', featureId: null, type: null };
    expect(filterStories(mixed, 'KAN', { ...none, creatorIds: [] })).toHaveLength(2);
    expect(filterStories(mixed, 'KAN', { ...none, creatorIds: [7] }).map((s) => s.id)).toEqual([1]);
    expect(filterStories(mixed, 'KAN', { ...none, creatorIds: [8] })).toEqual([]);
  });
});
