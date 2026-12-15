// SPDX-License-Identifier: AGPL-3.0-only
import { Feature } from '../../model/backlog';
import { canRankFeatures, countFeatures, filterFeatures, sortFeatures } from './feature-view';
import { feature } from './testing';

describe('feature view', () => {
  const features: Feature[] = [
    feature({
      id: 3,
      name: 'Beta',
      rank: 1,
      state: 'DONE',
      storyCount: 2,
      businessValue: 5,
      createdAt: '2026-01-02T10:00:00.5Z',
    }),
    feature({
      id: 1,
      name: 'alpha',
      rank: 2,
      state: 'TODO',
      storyCount: 7,
      businessValue: null,
      createdAt: '2026-01-02T10:00:00.25Z',
    }),
    feature({
      id: 2,
      createdAt: '2026-01-01T09:00:00Z',
      name: 'Gamma',
      rank: 3,
      state: 'IN_PROGRESS',
      storyCount: 2,
      businessValue: 9,
    }),
  ];
  const ids = (list: Feature[]) => list.map((item) => item.id);

  it('sorts by rank, creation date, name, stories, value and state', () => {
    expect(ids(sortFeatures(features, 'rank', false))).toEqual([3, 1, 2]);
    expect(ids(sortFeatures(features, 'date', false))).toEqual([2, 1, 3]);
    expect(ids(sortFeatures(features, 'name', false))).toEqual([1, 3, 2]);
    expect(ids(sortFeatures(features, 'value', false))).toEqual([1, 3, 2]);
    expect(ids(sortFeatures(features, 'state', false))).toEqual([1, 2, 3]);
  });

  it('breaks ties by rank, in both directions', () => {
    expect(ids(sortFeatures(features, 'stories', false))).toEqual([3, 2, 1]);
    expect(ids(sortFeatures(features, 'stories', true))).toEqual([1, 2, 3]);
  });

  it('reverses the order and leaves the input untouched', () => {
    expect(ids(sortFeatures(features, 'name', true))).toEqual([2, 3, 1]);
    expect(ids(features)).toEqual([3, 1, 2]);
  });

  it('filters by state and counts each filter', () => {
    expect(ids(filterFeatures(features, 'ALL'))).toEqual([3, 1, 2]);
    expect(ids(filterFeatures(features, 'IN_PROGRESS'))).toEqual([2]);
    expect(countFeatures(features, 'DONE')).toBe(1);
    expect(countFeatures(features, 'ALL')).toBe(3);
  });

  it('only lets the rank be changed from the unfiltered ascending rank order', () => {
    expect(canRankFeatures('rank', false, 'ALL')).toBe(true);
    expect(canRankFeatures('rank', true, 'ALL')).toBe(false);
    expect(canRankFeatures('name', false, 'ALL')).toBe(false);
    expect(canRankFeatures('rank', false, 'TODO')).toBe(false);
  });
});
