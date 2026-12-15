// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

export type StoryType = 'USER_STORY' | 'DEFECT' | 'TECHNICAL';
export type StoryState =
  'SUGGESTED' | 'ACCEPTED' | 'ESTIMATED' | 'PLANNED' | 'IN_PROGRESS' | 'DONE';
export type StoryTestState = 'NO_TEST' | 'TO_CHECK' | 'FAILED' | 'SUCCESS';
export type AcceptanceTestState = 'TO_CHECK' | 'FAILED' | 'SUCCESS';
export type FeatureType = 'FUNCTIONAL' | 'ENABLER';
export type FeatureState = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type StoryBucket = 'SANDBOX' | 'BACKLOG';
export type BadgeAppearance = 'neutral' | 'info' | 'warning' | 'positive' | 'negative';

export const STORY_TYPES: StoryType[] = ['USER_STORY', 'DEFECT', 'TECHNICAL'];
export const ACCEPTANCE_TEST_STATES: AcceptanceTestState[] = ['TO_CHECK', 'FAILED', 'SUCCESS'];
export const FEATURE_TYPES: FeatureType[] = ['FUNCTIONAL', 'ENABLER'];
export const FEATURE_STATES: FeatureState[] = ['TODO', 'IN_PROGRESS', 'DONE'];
export const FIBONACCI_VALUES = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
export const DEFAULT_FEATURE_COLOR = '#3b82f6';
export const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export interface Feature {
  id: number;
  uid: number;
  name: string;
  description: string | null;
  notes: string | null;
  color: string;
  businessValue: number | null;
  type: FeatureType;
  rank: number;
  releaseId: number | null;
  state: FeatureState;
  storyCount: number;
  doneStoryCount: number;
  totalEffort: number | null;
  createdAt: string;
  doneAt: string | null;
  tags: string[];
  attachmentCount: number;
}

export interface FeatureRequest {
  name: string;
  description: string;
  notes: string;
  color: string;
  businessValue: number | null;
  type: FeatureType;
  releaseId: number | null;
  /** Omitted keeps the current tags. */
  tags?: string[];
}

export interface Story {
  id: number;
  uid: number;
  /** KAN-12 */
  ref: string;
  name: string;
  description: string | null;
  notes: string | null;
  type: StoryType;
  state: StoryState;
  rank: number | null;
  effort: number | null;
  businessValue: number | null;
  origin: string | null;
  affectVersion: string | null;
  creator: UserSummary | null;
  featureId: number | null;
  sprintId: number | null;
  dependsOnId: number | null;
  testState: StoryTestState;
  acceptanceTestCount: number;
  acceptanceTestFailedCount: number;
  acceptanceTestToCheckCount: number;
  taskCount: number;
  doneTaskCount: number;
  commentCount: number;
  /** Doc pages of the same project that cite the story. */
  docCount: number;
  attachmentCount: number;
  remainingTime: number | null;
  suggestedAt: string | null;
  acceptedAt: string | null;
  estimatedAt: string | null;
  plannedAt: string | null;
  inProgressAt: string | null;
  doneAt: string | null;
  tags: string[];
  /** Kanban board column; null means the first column of the story state category. */
  kanbanColumnId: number | null;
  /** Story template it was created from; pre-selects "Generate tasks". */
  templateId: number | null;
  /** Own colour `#rrggbb`, shown as the card's top band and tint; null for none. */
  color: string | null;
  /** Actors the story is written for, by name. */
  actorIds: number[];
}

export interface StoryRequest {
  name: string;
  description: string;
  notes: string;
  type: StoryType;
  featureId: number | null;
  dependsOnId: number | null;
  businessValue: number | null;
  origin: string | null;
  affectVersion: string | null;
  /** Omitted keeps the current tags. */
  tags?: string[];
  /** Creation only: fills the empty type and description and creates the template tasks. */
  templateId?: number | null;
  /** Omitted keeps the current colour (on creation, the template's); an empty string clears it. */
  color?: string;
  /** Omitted keeps the current actors. */
  actorIds?: number[];
}

/** Update request that keeps every field of a story, for changes of one field (bulk edit). */
export function storyRequestOf(story: Story): StoryRequest {
  return {
    name: story.name,
    description: story.description ?? '',
    notes: story.notes ?? '',
    type: story.type,
    featureId: story.featureId,
    dependsOnId: story.dependsOnId,
    businessValue: story.businessValue,
    origin: story.origin,
    affectVersion: story.affectVersion,
    tags: story.tags,
  };
}

export interface StoryFilter {
  bucket?: StoryBucket;
  sprintId?: number;
  featureId?: number;
  state?: StoryState;
}

export interface AcceptanceTest {
  id: number;
  uid: number;
  storyId: number;
  name: string;
  description: string | null;
  state: AcceptanceTestState;
  rank: number;
  creator: UserSummary | null;
}

export interface AcceptanceTestRequest {
  name: string;
  description: string;
}

export function storyStateAppearance(state: StoryState): BadgeAppearance {
  switch (state) {
    case 'SUGGESTED':
      return 'neutral';
    case 'IN_PROGRESS':
      return 'warning';
    case 'DONE':
      return 'positive';
    default:
      return 'info';
  }
}

export function testStateAppearance(state: StoryTestState | AcceptanceTestState): BadgeAppearance {
  switch (state) {
    case 'FAILED':
      return 'negative';
    case 'SUCCESS':
      return 'positive';
    default:
      return 'neutral';
  }
}

export function testStateIcon(state: StoryTestState | AcceptanceTestState): string {
  switch (state) {
    case 'FAILED':
      return '@tui.circle-x';
    case 'SUCCESS':
      return '@tui.circle-check';
    case 'TO_CHECK':
      return '@tui.circle-help';
    default:
      return '@tui.minus';
  }
}

export function featureStateAppearance(state: FeatureState): BadgeAppearance {
  switch (state) {
    case 'IN_PROGRESS':
      return 'warning';
    case 'DONE':
      return 'positive';
    default:
      return 'neutral';
  }
}

const STORY_STATE_ICONS: Record<StoryState, string> = {
  SUGGESTED: '@tui.lightbulb',
  ACCEPTED: '@tui.thumbs-up',
  ESTIMATED: '@tui.gauge',
  PLANNED: '@tui.calendar',
  IN_PROGRESS: '@tui.clock',
  DONE: '@tui.circle-check',
};

export function storyStateIcon(state: StoryState): string {
  return STORY_STATE_ICONS[state];
}

export const BACKLOG_VIEWS = ['sandbox', 'backlog', 'done', 'all'] as const;
export type BacklogView = (typeof BACKLOG_VIEWS)[number];

/** The stories of each view of the backlog page, as a story list filter. */
export const BACKLOG_VIEW_FILTERS: Record<BacklogView, StoryFilter> = {
  sandbox: { bucket: 'SANDBOX' },
  backlog: { bucket: 'BACKLOG' },
  done: { state: 'DONE' },
  all: {},
};

const STORY_TYPE_ICONS: Record<StoryType, string> = {
  USER_STORY: '@tui.bookmark',
  DEFECT: '@tui.bug',
  TECHNICAL: '@tui.wrench',
};

export function storyTypeIcon(type: StoryType): string {
  return STORY_TYPE_ICONS[type];
}

export function progressStateIcon(state: 'TODO' | 'WAIT' | 'IN_PROGRESS' | 'DONE'): string {
  switch (state) {
    case 'IN_PROGRESS':
      return '@tui.clock';
    case 'DONE':
      return '@tui.circle-check';
    default:
      return '@tui.circle-dashed';
  }
}

const KANBAN_STATES: readonly StoryState[] = ['ACCEPTED', 'ESTIMATED', 'IN_PROGRESS', 'DONE'];

/** Whether the Kanban board shows the story (the server's Kanban list: these states, no sprint). */
export function onKanbanBoard(story: Pick<Story, 'sprintId' | 'state'>): boolean {
  return story.sprintId === null && KANBAN_STATES.includes(story.state);
}

export function featureStateIcon(state: FeatureState): string {
  return progressStateIcon(state);
}

/** The criteria of the backlog filter bar. */
export interface StoryFilters {
  search: string;
  featureId: number | null;
  type: StoryType | null;
  tag?: string | null;
  /** Creators kept by the member filter; empty keeps every story. */
  creatorIds?: readonly number[];
  actorId?: number | null;
}
