// SPDX-License-Identifier: AGPL-3.0-only
import { StoryFilters, StoryType } from './backlog';

/** A backlog filter saved under a name: private to its owner, or shared with the project. */
export interface SavedFilter {
  id: number;
  name: string;
  shared: boolean;
  ownerId: number;
  /** The caller owns it. */
  mine: boolean;
  /** The caller may rename, change or delete it: its owner, or a Product Owner or Scrum Master when shared. */
  editable: boolean;
  search: string | null;
  featureId: number | null;
  storyType: StoryType | null;
  tag: string | null;
  creatorIds: number[];
  actorId: number | null;
}

/** The complete filter: an update replaces every criterion. */
export interface SavedFilterRequest {
  name: string;
  shared: boolean;
  search: string | null;
  featureId: number | null;
  storyType: StoryType | null;
  tag: string | null;
  creatorIds: number[];
  actorId: number | null;
}

export const MAX_SAVED_FILTER_NAME = 100;

export type SavedCriteria = Omit<SavedFilterRequest, 'name' | 'shared'>;

/** The bar's criteria as the server stores them: blanks as null, creators sorted. */
export function savedCriteria(filters: StoryFilters): SavedCriteria {
  return {
    search: filters.search.trim() || null,
    featureId: filters.featureId,
    storyType: filters.type,
    tag: filters.tag || null,
    creatorIds: [...(filters.creatorIds ?? [])].sort((a, b) => a - b),
    actorId: filters.actorId ?? null,
  };
}

export function storyFilters(filter: SavedFilter): StoryFilters {
  return {
    search: filter.search ?? '',
    featureId: filter.featureId,
    type: filter.storyType,
    tag: filter.tag,
    creatorIds: filter.creatorIds,
    actorId: filter.actorId,
  };
}

/** Same criteria, the tag ignoring case like the backlog filter. */
export function sameCriteria(filter: SavedFilter, criteria: SavedCriteria): boolean {
  const own = savedCriteria(storyFilters(filter));
  return (
    own.search === criteria.search &&
    own.featureId === criteria.featureId &&
    own.storyType === criteria.storyType &&
    (own.tag ?? '').toLowerCase() === (criteria.tag ?? '').toLowerCase() &&
    own.creatorIds.join() === criteria.creatorIds.join() &&
    own.actorId === criteria.actorId
  );
}
