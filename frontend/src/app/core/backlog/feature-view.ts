// SPDX-License-Identifier: AGPL-3.0-only
import { Feature, FeatureState } from '../../model/backlog';

/** Legacy "Sort by" choices of the Features window (`features.controllers.js` `orderBy`). */
export const FEATURE_SORTS = ['rank', 'date', 'name', 'stories', 'value', 'state'] as const;
export type FeatureSort = (typeof FEATURE_SORTS)[number];

export const FEATURE_FILTERS = ['ALL', 'TODO', 'IN_PROGRESS', 'DONE'] as const;
export type FeatureFilter = (typeof FEATURE_FILTERS)[number];

const STATE_ORDER: Record<FeatureState, number> = { TODO: 0, IN_PROGRESS: 1, DONE: 2 };

const COMPARATORS: Record<FeatureSort, (a: Feature, b: Feature) => number> = {
  rank: (a, b) => a.rank - b.rank,
  date: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name),
  stories: (a, b) => a.storyCount - b.storyCount,
  value: (a, b) => (a.businessValue ?? 0) - (b.businessValue ?? 0),
  state: (a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state],
};

export function filterFeatures(features: readonly Feature[], filter: FeatureFilter): Feature[] {
  return filter === 'ALL' ? [...features] : features.filter((feature) => feature.state === filter);
}

export function countFeatures(features: readonly Feature[], filter: FeatureFilter): number {
  return filterFeatures(features, filter).length;
}

/** Ties keep the rank order, so equal names or values stay in the backlog order. */
export function sortFeatures(
  features: readonly Feature[],
  sort: FeatureSort,
  reverse: boolean,
): Feature[] {
  const compare = COMPARATORS[sort];
  const direction = reverse ? -1 : 1;
  return [...features].sort(
    (a, b) => compare(a, b) * direction || COMPARATORS.rank(a, b) * direction,
  );
}

/**
 * Dragging only makes sense when the list shows the real rank order: sorted by rank, ascending,
 * without a filter (as legacy `isSortableFeature`).
 */
export function canRankFeatures(
  sort: FeatureSort,
  reverse: boolean,
  filter: FeatureFilter,
): boolean {
  return sort === 'rank' && !reverse && filter === 'ALL';
}
