// SPDX-License-Identifier: AGPL-3.0-only
import { SavedFilter, sameCriteria, savedCriteria, storyFilters } from './saved-filter';

function saved(overrides: Partial<SavedFilter>): SavedFilter {
  return {
    id: 1,
    name: 'Filter',
    shared: false,
    ownerId: 1,
    mine: true,
    editable: true,
    search: null,
    featureId: null,
    storyType: null,
    tag: null,
    creatorIds: [],
    actorId: null,
    ...overrides,
  };
}

describe('saved filter criteria', () => {
  it('stores blanks as null and sorts the creators', () => {
    expect(
      savedCriteria({ search: ' x ', featureId: 2, type: 'DEFECT', tag: '', creatorIds: [9, 3] }),
    ).toEqual({
      search: 'x',
      featureId: 2,
      storyType: 'DEFECT',
      tag: null,
      creatorIds: [3, 9],
      actorId: null,
    });
  });

  it('gives back the bar criteria of a saved filter', () => {
    expect(storyFilters(saved({ tag: 'ui', creatorIds: [4] }))).toEqual({
      search: '',
      featureId: null,
      type: null,
      tag: 'ui',
      creatorIds: [4],
      actorId: null,
    });
  });

  it('compares the tag ignoring case', () => {
    const filter = saved({ tag: 'UI' });
    expect(sameCriteria(filter, savedCriteria({ ...storyFilters(filter), tag: 'ui' }))).toBe(true);
    expect(sameCriteria(filter, savedCriteria({ ...storyFilters(filter), tag: 'api' }))).toBe(
      false,
    );
  });

  it('keeps the actor and tells filters of another actor apart', () => {
    const filter = saved({ actorId: 7 });
    expect(storyFilters(filter).actorId).toBe(7);
    expect(sameCriteria(filter, savedCriteria({ ...storyFilters(filter), actorId: 8 }))).toBe(
      false,
    );
    expect(sameCriteria(filter, savedCriteria(storyFilters(filter)))).toBe(true);
  });
});
