// SPDX-License-Identifier: AGPL-3.0-only
import { UserSummary } from './project';

export const RETROSPECTIVE_APP = 'retrospective';

export type RetrospectiveTemplate = 'KEEP_IMPROVE_IDEAS' | 'START_STOP_CONTINUE';
export const RETROSPECTIVE_TEMPLATES: readonly RetrospectiveTemplate[] = [
  'KEEP_IMPROVE_IDEAS',
  'START_STOP_CONTINUE',
];
export type RetrospectiveState = 'OPEN' | 'CLOSED';
export type RetrospectiveActionKind = 'TASK' | 'STORY';

/** The task or story a card became; `sprintId` is the task's sprint. */
export interface RetrospectiveAction {
  kind: RetrospectiveActionKind;
  id: number;
  uid: number;
  name: string;
  sprintId: number | null;
}

/** A card has no author: `mine` only tells whether the reader wrote it. */
export interface RetrospectiveCard {
  id: number;
  column: string;
  text: string;
  votes: number;
  voted: boolean;
  mine: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /** Changed since written; no time, so that nobody can tell who was typing. */
  edited: boolean;
  action: RetrospectiveAction | null;
}

/** A board as the signed-in user sees it (`GET /projects/{id}/retrospectives/{id}`). */
export interface RetrospectiveBoard {
  id: number;
  sprintId: number;
  template: RetrospectiveTemplate;
  state: RetrospectiveState;
  columns: string[];
  votesPerMember: number;
  votesLeft: number;
  canContribute: boolean;
  canManage: boolean;
  openedBy: UserSummary | null;
  openedAt: string;
  closedBy: UserSummary | null;
  closedAt: string | null;
  cards: RetrospectiveCard[];
}

export interface RetrospectiveSummary {
  id: number;
  sprintId: number;
  template: RetrospectiveTemplate;
  state: RetrospectiveState;
  cardCount: number;
  openedAt: string;
  closedAt: string | null;
}

export interface RetrospectiveCardRequest {
  column: string;
  text: string;
}

export interface RetrospectiveActionRequest {
  kind: RetrospectiveActionKind;
  taskType?: 'URGENT' | 'RECURRENT';
  name?: string;
}

/** Same limit as the backend. */
export const RETROSPECTIVE_CARD_MAX = 1000;
