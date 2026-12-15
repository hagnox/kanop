// SPDX-License-Identifier: AGPL-3.0-only
import { BadgeAppearance, progressStateIcon } from './backlog';

export type ReleaseState = 'WAIT' | 'IN_PROGRESS' | 'DONE';
export type SprintState = 'WAIT' | 'IN_PROGRESS' | 'DONE';

export interface Release {
  id: number;
  name: string;
  vision: string | null;
  startDate: string;
  endDate: string;
  state: ReleaseState;
  orderNumber: number;
  /** R2: the rank of the release in the project. */
  ref: string;
  inProgressAt: string | null;
  doneAt: string | null;
  sprintCount: number;
  openSprintCount: number;
  attachmentCount: number;
  featureIds: number[];
  plannedEffort: number | null;
  doneEffort: number | null;
}

export interface ReleaseRequest {
  name: string;
  vision: string;
  startDate: string;
  endDate: string;
}

export interface Sprint {
  id: number;
  releaseId: number;
  orderNumber: number;
  /** Same as {@link number}, kept for existing callers. */
  index: number;
  /** Number in the project, never reused. */
  number: number;
  /** S7 */
  ref: string;
  goal: string | null;
  startDate: string;
  endDate: string;
  state: SprintState;
  velocity: number | null;
  capacity: number | null;
  plannedEffort: number | null;
  initialRemainingTime: number | null;
  remainingTime: number | null;
  deliveredVersion: string | null;
  retrospective: string | null;
  doneDefinition: string | null;
  storyCount: number;
  doneStoryCount: number;
  attachmentCount: number;
  inProgressAt: string | null;
  doneAt: string | null;
}

export interface SprintRequest {
  goal: string;
  startDate: string;
  endDate: string;
  deliveredVersion: string;
  retrospective: string;
  doneDefinition: string;
}

export const DEFAULT_SPRINT_DURATION_DAYS = 14;

export function planningStateAppearance(state: ReleaseState | SprintState): BadgeAppearance {
  switch (state) {
    case 'IN_PROGRESS':
      return 'warning';
    case 'DONE':
      return 'positive';
    default:
      return 'neutral';
  }
}

export function planningStateIcon(state: ReleaseState | SprintState): string {
  return progressStateIcon(state);
}
