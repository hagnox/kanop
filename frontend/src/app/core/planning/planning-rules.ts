// SPDX-License-Identifier: AGPL-3.0-only
import { Story } from '../../model/backlog';
import { Release, Sprint } from '../../model/planning';

export type PlanTarget = { kind: 'backlog' } | { kind: 'sprint'; sprint: Sprint };

export type DropAction =
  | { type: 'plan'; sprintId: number; rank: number }
  | { type: 'unplan' }
  | { type: 'rank'; sprintId: number; rank: number };

export interface ReleaseContext {
  releases: readonly Release[];
  sprints: readonly Sprint[];
  inProgressSprintId: number | null;
}

export interface ReleaseActions {
  edit: boolean;
  delete: boolean;
  activate: boolean;
  close: boolean;
  reopen: boolean;
  createSprint: boolean;
  generateSprints: boolean;
  /** Legacy release "Auto planning": a release not done with a waiting sprint. */
  autoPlan: boolean;
  /** Legacy release "Unplan all": a waiting sprint of the release holds unfinished stories. */
  unplanAll: boolean;
}

export interface SprintActions {
  edit: boolean;
  delete: boolean;
  activate: boolean;
  close: boolean;
  reopen: boolean;
  /** Legacy "Auto planning": waiting sprints only. */
  autoPlan: boolean;
  /** Legacy "Unplan all": a sprint that is not done and holds unfinished stories. */
  unplanAll: boolean;
}

export const NO_SPRINT_ACTIONS: SprintActions = {
  edit: false,
  delete: false,
  activate: false,
  close: false,
  reopen: false,
  autoPlan: false,
  unplanAll: false,
};

export interface StoryPlanActions {
  plan: boolean;
  unplan: boolean;
  done: boolean;
  undone: boolean;
  rank: boolean;
}

const NONE_RELEASE: ReleaseActions = {
  edit: false,
  delete: false,
  activate: false,
  close: false,
  reopen: false,
  createSprint: false,
  generateSprints: false,
  autoPlan: false,
  unplanAll: false,
};

export function releaseActions(
  release: Release,
  canPlan: boolean,
  context: ReleaseContext,
): ReleaseActions {
  if (!canPlan) {
    return NONE_RELEASE;
  }
  const ordered = [...context.releases].sort((a, b) => a.orderNumber - b.orderNumber);
  const index = ordered.findIndex((r) => r.id === release.id);
  const previous = index > 0 ? ordered[index - 1] : null;
  const next = index >= 0 ? (ordered[index + 1] ?? null) : null;
  const otherInProgress = ordered.some((r) => r.id !== release.id && r.state === 'IN_PROGRESS');
  const openSprints =
    release.openSprintCount > 0 ||
    context.sprints.some((s) => s.releaseId === release.id && s.state !== 'DONE');
  const waiting = context.sprints.filter((s) => s.releaseId === release.id && s.state === 'WAIT');
  return {
    edit: true,
    delete: release.state === 'WAIT',
    activate:
      release.state === 'WAIT' &&
      !otherInProgress &&
      (previous === null || previous.state === 'DONE'),
    close: release.state === 'IN_PROGRESS' && !openSprints,
    reopen:
      release.state === 'DONE' && !otherInProgress && (next === null || next.state === 'WAIT'),
    createSprint: release.state !== 'DONE',
    generateSprints: release.state !== 'DONE',
    autoPlan: release.state !== 'DONE' && waiting.length > 0,
    unplanAll: release.state !== 'DONE' && waiting.some((s) => s.storyCount > s.doneStoryCount),
  };
}

export function sprintActions(
  sprint: Sprint,
  release: Release,
  canPlan: boolean,
  context: ReleaseContext,
): SprintActions {
  if (!canPlan) {
    return NO_SPRINT_ACTIONS;
  }
  const siblings = context.sprints
    .filter((s) => s.releaseId === sprint.releaseId)
    .sort((a, b) => a.orderNumber - b.orderNumber);
  const index = siblings.findIndex((s) => s.id === sprint.id);
  const previous = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 ? (siblings[index + 1] ?? null) : null;
  const otherInProgress =
    context.inProgressSprintId !== null && context.inProgressSprintId !== sprint.id;
  return {
    edit: true,
    delete: sprint.state === 'WAIT',
    activate:
      sprint.state === 'WAIT' &&
      release.state !== 'DONE' &&
      !otherInProgress &&
      (previous === null || previous.state === 'DONE'),
    close: sprint.state === 'IN_PROGRESS',
    reopen:
      sprint.state === 'DONE' &&
      release.state === 'IN_PROGRESS' &&
      !otherInProgress &&
      (next === null || next.state === 'WAIT'),
    autoPlan: sprint.state === 'WAIT',
    unplanAll: sprint.state !== 'DONE' && sprint.storyCount > sprint.doneStoryCount,
  };
}

/** The sprint menu item shown as the button next to the menu. */
export type SprintShortcut = 'close' | 'activate' | 'planStories' | 'reopen' | 'taskBoard';

/**
 * Legacy `shortcutMenu` of a sprint: the first visible item of the menu (Plan stories, Activate,
 * Reactivate, Stop, Task board...), where Activate jumps ahead once the sprint holds stories or its
 * start date has come. Deviation: Stop stays the shortcut of a running sprint (legacy promotes Task
 * board until the end date).
 */
export function sprintShortcut(
  sprint: Sprint,
  actions: SprintActions,
  canPlanStories: boolean,
  today: Date = new Date(),
): SprintShortcut {
  if (actions.close) {
    return 'close';
  }
  const due = sprint.storyCount > 0 || remainingDays(sprint.startDate, today) <= 0;
  if (actions.activate && due) {
    return 'activate';
  }
  if (canPlanStories && sprint.state !== 'DONE') {
    return 'planStories';
  }
  if (actions.activate) {
    return 'activate';
  }
  return actions.reopen ? 'reopen' : 'taskBoard';
}

export function storyPlanActions(
  story: Story,
  sprint: Sprint | null,
  canPlan: boolean,
): StoryPlanActions {
  if (!canPlan) {
    return { plan: false, unplan: false, done: false, undone: false, rank: false };
  }
  const open = story.state === 'PLANNED' || story.state === 'IN_PROGRESS';
  const editableSprint = sprint !== null && sprint.state !== 'DONE';
  return {
    plan: sprint === null ? story.state === 'ESTIMATED' : open && editableSprint,
    unplan: sprint !== null && open && editableSprint,
    done: sprint?.state === 'IN_PROGRESS' && story.state === 'IN_PROGRESS',
    undone: sprint?.state === 'IN_PROGRESS' && story.state === 'DONE',
    rank: sprint !== null && editableSprint && story.state !== 'DONE',
  };
}

export function canDropStory(
  story: Story,
  from: PlanTarget,
  to: PlanTarget,
  canPlan: boolean,
): boolean {
  if (!canPlan) {
    return false;
  }
  if (to.kind === 'backlog') {
    return from.kind === 'sprint' && storyPlanActions(story, from.sprint, true).unplan;
  }
  if (to.sprint.state === 'DONE') {
    return false;
  }
  if (from.kind === 'backlog') {
    return story.state === 'ESTIMATED';
  }
  return (
    storyPlanActions(story, from.sprint, true).plan &&
    (from.sprint.id !== to.sprint.id || story.state !== 'DONE')
  );
}

export function dropAction(
  story: Story,
  from: PlanTarget,
  to: PlanTarget,
  index: number,
  canPlan: boolean,
): DropAction | null {
  if (!canDropStory(story, from, to, canPlan)) {
    return null;
  }
  if (to.kind === 'backlog') {
    return { type: 'unplan' };
  }
  const rank = index + 1;
  if (from.kind === 'sprint' && from.sprint.id === to.sprint.id) {
    return { type: 'rank', sprintId: to.sprint.id, rank };
  }
  return { type: 'plan', sprintId: to.sprint.id, rank };
}

export function planningProgress(planned: number | null, capacity: number | null): number {
  const total = capacity ?? 0;
  if (total <= 0) {
    return 0;
  }
  return Math.min(100, Math.round(((planned ?? 0) / total) * 100));
}

export function remainingDays(endDate: string, today: Date = new Date()): number {
  const end = new Date(`${endDate}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export interface SprintCountdown {
  key: 'planning.sprints.startsIn' | 'planning.sprints.daysLeft' | 'planning.sprints.overdue';
  days: number;
}

/** A sprint started before its planned start date counts down to that date, not to its end. */
export function sprintCountdown(
  startDate: string,
  endDate: string,
  today: Date = new Date(),
): SprintCountdown {
  const untilStart = remainingDays(startDate, today);
  if (untilStart > 0) {
    return { key: 'planning.sprints.startsIn', days: untilStart };
  }
  const left = remainingDays(endDate, today);
  return left >= 0
    ? { key: 'planning.sprints.daysLeft', days: left }
    : { key: 'planning.sprints.overdue', days: -left };
}

/** Why an auto planning planned nothing, for the message that reports it. */
export type AutoPlanMiss = 'noEstimated' | 'noWaiting' | 'full';

/**
 * The server stops at the first estimated story that fits no waiting sprint, so with estimated
 * stories and a waiting sprint an empty run means the sprints are full at the planned velocity.
 */
export function autoPlanMiss(estimated: number, waiting: number): AutoPlanMiss {
  if (estimated === 0) {
    return 'noEstimated';
  }
  return waiting === 0 ? 'noWaiting' : 'full';
}
