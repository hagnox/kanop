// SPDX-License-Identifier: AGPL-3.0-only
import { BoardColumn } from '../../model/board-column';
import { StoryState } from '../../model/backlog';
import { SprintState } from '../../model/planning';
import { SprintTaskType, Task, TaskState } from '../../model/task';

export interface TaskActor {
  userId: number | null;
  write: boolean;
  poOrSm: boolean;
  admin: boolean;
}

export interface TaskScope {
  /** Null for a task outside any sprint (story in the backlog, Kanban project). */
  sprintState: SprintState | null;
  storyState: StoryState | null;
}

export interface TaskActions {
  changeState: boolean;
  rank: boolean;
  edit: boolean;
  estimate: boolean;
  block: boolean;
  take: boolean;
  release: boolean;
  remove: boolean;
  /** A to-do copy in the same story or lane (backend `TaskService.copy`). */
  copy: boolean;
  /** Replaced by a sandbox story: who may delete the open task (backend `TaskConversionService`). */
  turnIntoStory: boolean;
  /**
   * Under another story of the project, in any sprint (backend `TaskService.moveToStory`): who may
   * change the task's state, as the move may send it back to To do.
   */
  moveToStory: boolean;
}

/** A board cell: a swimlane row and a column, whose category is the task state. */
export interface CellTarget {
  row: string;
  column: number;
  state: TaskState;
  /** Story of the row; absent on the urgent and recurrent lanes. */
  storyId?: number;
  lane?: SprintTaskType;
  storyDone?: boolean;
}

/** A swimlane a task can be moved to from the keyboard. */
export interface RowTarget {
  key: string;
  label: string;
  storyId?: number;
  lane?: SprintTaskType;
  storyDone: boolean;
}

export type TaskDrop =
  | { type: 'state'; state: TaskState; column: number; rank: number }
  | {
      type: 'relocate';
      state: TaskState;
      column: number;
      rank: number;
      storyId?: number;
      lane?: SprintTaskType;
    }
  | { type: 'rank'; rank: number };

export const NO_TASK_ACTIONS: TaskActions = {
  changeState: false,
  rank: false,
  edit: false,
  estimate: false,
  block: false,
  take: false,
  release: false,
  remove: false,
  copy: false,
  turnIntoStory: false,
  moveToStory: false,
};

export function taskActions(task: Task, scope: TaskScope, actor: TaskActor): TaskActions {
  if (!actor.write || scope.sprintState === 'DONE') {
    return NO_TASK_ACTIONS;
  }
  const running = scope.sprintState === 'IN_PROGRESS';
  const mine = actor.userId !== null && task.responsible?.id === actor.userId;
  const created = actor.userId !== null && task.creator?.id === actor.userId;
  const open = task.state !== 'DONE';
  const reopenBlocked = !open && scope.storyState === 'DONE';
  const remove = actor.poOrSm || (open && (mine || created));
  const actsOnState = actor.poOrSm || mine || created || task.responsible === null;
  return {
    changeState: running && !reopenBlocked && actsOnState,
    rank: running,
    edit: true,
    estimate: open,
    block: open,
    take: open && task.responsible === null,
    release: open && task.responsible !== null && (mine || actor.poOrSm || actor.admin),
    remove,
    copy: scope.storyState !== 'DONE',
    turnIntoStory: open && remove,
    moveToStory: open && scope.storyState !== 'DONE' && actsOnState,
  };
}

/**
 * A story takes tasks until it is done, and while its sprint, if any, is not done (backend
 * `TaskService.createForStory`): a story outside any sprint (backlog, Kanban) takes them too.
 */
export function canCreateStoryTask(
  sprintState: SprintState | null,
  storyState: StoryState | null,
  write: boolean,
): boolean {
  return write && sprintState !== 'DONE' && storyState !== 'DONE';
}

/** Task board: a cell belongs to a sprint, so a board without a sprint creates nothing. */
export function canCreateTask(
  sprintState: SprintState | null,
  storyState: StoryState | null,
  write: boolean,
): boolean {
  return sprintState !== null && canCreateStoryTask(sprintState, storyState, write);
}

export function rowKeyOf(task: Task): string {
  return task.storyId !== null ? `story-${task.storyId}` : task.type;
}

/** Columns a task can be moved to from the keyboard: every column but its own. */
export function moveTargets(
  columns: readonly BoardColumn[],
  current: BoardColumn | null,
  actions: TaskActions,
): BoardColumn[] {
  return actions.changeState ? columns.filter((column) => column.id !== current?.id) : [];
}

/**
 * Rows a task can move to: every other row except the stories that are done, and none at all
 * from the row of a done story (its tasks cannot leave).
 */
export function rowMoveTargets(rows: readonly RowTarget[], currentKey: string): RowTarget[] {
  const current = rows.find((row) => row.key === currentKey);
  if (!current || current.storyDone) {
    return [];
  }
  return rows.filter((row) => row.key !== currentKey && !row.storyDone);
}

export function canDropTask(actions: TaskActions, from: CellTarget, to: CellTarget): boolean {
  if (from.row !== to.row) {
    const known = to.storyId !== undefined || to.lane !== undefined;
    return actions.changeState && known && !from.storyDone && !to.storyDone;
  }
  return from.column === to.column ? actions.rank : actions.changeState;
}

export function dropTaskAction(
  actions: TaskActions,
  from: CellTarget,
  to: CellTarget,
  index: number,
): TaskDrop | null {
  if (!canDropTask(actions, from, to)) {
    return null;
  }
  const rank = index + 1;
  if (from.row !== to.row) {
    return {
      type: 'relocate',
      state: to.state,
      column: to.column,
      rank,
      ...(to.storyId === undefined ? {} : { storyId: to.storyId }),
      ...(to.lane === undefined ? {} : { lane: to.lane }),
    };
  }
  return from.column === to.column
    ? { type: 'rank', rank }
    : { type: 'state', state: to.state, column: to.column, rank };
}

export function remainingProgress(initial: number | null, remaining: number | null): number {
  const total = initial ?? 0;
  if (total <= 0) {
    return 0;
  }
  const done = Math.max(0, total - (remaining ?? total));
  return Math.min(100, Math.round((done / total) * 100));
}

export function applyRanks(tasks: readonly Task[], ordered: readonly Task[]): Task[] {
  const ranked = new Map(ordered.map((task, i) => [task.id, i + 1]));
  return tasks.map((task) =>
    ranked.has(task.id) ? { ...task, rank: ranked.get(task.id) as number } : task,
  );
}

/** Legacy task board filters. */
export const TASK_FILTERS = ['ALL', 'MINE', 'FREE', 'BLOCKED'] as const;
export type TaskFilter = (typeof TASK_FILTERS)[number];

export function filterTasks(
  tasks: readonly Task[],
  filter: TaskFilter,
  userId: number | null,
): Task[] {
  switch (filter) {
    case 'MINE':
      return tasks.filter((task) => task.responsible !== null && task.responsible.id === userId);
    case 'FREE':
      return tasks.filter((task) => task.responsible === null);
    case 'BLOCKED':
      return tasks.filter((task) => task.blocked);
    default:
      return [...tasks];
  }
}

/**
 * Toolbar search of the task board: a part of the task name, or its number (`12` or `#12`).
 * With `#` only the number counts, so `#3` does not also keep every name holding a 3.
 */
export function searchTasks(tasks: readonly Task[], search: string): Task[] {
  const query = search.trim().toLowerCase();
  if (query === '' || query === '#') return [...tasks];
  if (query.startsWith('#')) return tasks.filter((task) => `#${task.uid}` === query);
  return tasks.filter((task) => task.name.toLowerCase().includes(query) || `${task.uid}` === query);
}

/** Legacy threshold above which the done tasks of a row are folded behind a button. */
export const DONE_TASK_LIMIT = 5;

/**
 * Whether a Done cell folds its tasks, as in legacy: while the sprint runs, when the row holds at
 * least five done tasks or its story is done, until the user unfolds the row.
 */
export function doneTasksFolded(
  category: BoardColumn['category'],
  count: number,
  sprintState: SprintState | null,
  storyState: StoryState | null,
  unfolded: boolean,
): boolean {
  return (
    category === 'DONE' &&
    count > 0 &&
    sprintState !== 'DONE' &&
    !unfolded &&
    (storyState === 'DONE' || count >= DONE_TASK_LIMIT)
  );
}

/** The board shows a move at once; the rank is only a position until the reload renumbers. */
export function applyMove(
  tasks: readonly Task[],
  moved: Task,
  drop: Extract<TaskDrop, { type: 'state' | 'relocate' }>,
): Task[] {
  const placement =
    drop.type === 'relocate'
      ? drop.storyId === undefined
        ? { storyId: null, type: drop.lane ?? moved.type }
        : { storyId: drop.storyId, type: 'STORY' as const }
      : {};
  return tasks.map((task) =>
    task.id === moved.id
      ? { ...task, ...placement, state: drop.state, columnId: drop.column, rank: drop.rank - 0.5 }
      : task,
  );
}
