// SPDX-License-Identifier: AGPL-3.0-only
import { task } from '../backlog/testing';
import {
  doneTasksFolded,
  TaskActor,
  TaskScope,
  applyRanks,
  canCreateStoryTask,
  canCreateTask,
  applyMove,
  canDropTask,
  rowMoveTargets,
  dropTaskAction,
  filterTasks,
  searchTasks,
  moveTargets,
  remainingProgress,
  rowKeyOf,
  taskActions,
} from './task-rules';

const member: TaskActor = { userId: 1, write: true, poOrSm: false, admin: false };
const manager: TaskActor = { ...member, poOrSm: true };
const running: TaskScope = { sprintState: 'IN_PROGRESS', storyState: 'IN_PROGRESS' };
const mine = { id: 1, username: 'm', firstName: 'M', lastName: 'M' };
const other = { id: 2, username: 'o', firstName: 'O', lastName: 'O' };

describe('taskActions', () => {
  it('gives nothing without write access or in a done sprint', () => {
    expect(taskActions(task(), running, { ...member, write: false }).edit).toBe(false);
    const closed = taskActions(task(), { ...running, sprintState: 'DONE' }, manager);
    expect(Object.values(closed).every((allowed) => !allowed)).toBe(true);
  });

  it('lets any team member move an unassigned task', () => {
    expect(taskActions(task({ responsible: null }), running, member).changeState).toBe(true);
  });

  it('restricts an assigned task to its responsible, creator and PO/SM', () => {
    const assigned = task({ responsible: other, creator: other });
    expect(taskActions(assigned, running, member).changeState).toBe(false);
    expect(taskActions(task({ responsible: mine }), running, member).changeState).toBe(true);
    const byCreator = task({ responsible: other, creator: mine });
    expect(taskActions(byCreator, running, member).changeState).toBe(true);
    expect(taskActions(assigned, running, manager).changeState).toBe(true);
  });

  it('refuses state changes and ranking unless the sprint is in progress', () => {
    const waiting = taskActions(task(), { ...running, sprintState: 'WAIT' }, manager);
    expect(waiting.changeState).toBe(false);
    expect(waiting.rank).toBe(false);
    expect(waiting.edit).toBe(true);
  });

  it('refuses reopening a done task of a done story', () => {
    const done = task({ state: 'DONE', responsible: mine });
    expect(taskActions(done, { ...running, storyState: 'DONE' }, member).changeState).toBe(false);
    expect(taskActions(done, running, member).changeState).toBe(true);
  });

  it('offers take, release, block and estimate only on open tasks', () => {
    const open = taskActions(task({ responsible: mine }), running, member);
    expect(open).toMatchObject({ take: false, release: true, block: true, estimate: true });
    const done = taskActions(task({ state: 'DONE', responsible: mine }), running, member);
    expect(done).toMatchObject({ take: false, release: false, block: false, estimate: false });
    expect(taskActions(task({ responsible: null }), running, member).take).toBe(true);
  });

  it('copies a task of a story not done, and turns into a story only an open task its user may delete', () => {
    expect(taskActions(task({ responsible: other, creator: other }), running, member).copy).toBe(
      true,
    );
    expect(taskActions(task(), { ...running, storyState: 'DONE' }, manager).copy).toBe(false);
    expect(taskActions(task({ responsible: mine }), running, member).turnIntoStory).toBe(true);
    const held = task({ responsible: other, creator: other });
    expect(taskActions(held, running, member).turnIntoStory).toBe(false);
    expect(taskActions(held, running, manager).turnIntoStory).toBe(true);
    expect(taskActions(task({ state: 'DONE' }), running, manager).turnIntoStory).toBe(false);
  });

  it('moves an open task of a story not done to another story, for who may change its state', () => {
    const held = task({ responsible: other, creator: other });
    expect(taskActions(held, running, member).moveToStory).toBe(false);
    expect(taskActions(held, running, manager).moveToStory).toBe(true);
    expect(taskActions(task({ responsible: null }), running, member).moveToStory).toBe(true);
    expect(
      taskActions(task(), { sprintState: null, storyState: 'ACCEPTED' }, member).moveToStory,
    ).toBe(true);
    expect(taskActions(task({ state: 'DONE' }), running, manager).moveToStory).toBe(false);
    expect(taskActions(task(), { ...running, storyState: 'DONE' }, manager).moveToStory).toBe(
      false,
    );
  });

  it('offers take only on a free task: a held one must be released first', () => {
    const held = task({ responsible: other });
    expect(taskActions(held, running, member).take).toBe(false);
    expect(taskActions(held, running, manager).take).toBe(false);
    expect(taskActions(held, running, { ...manager, admin: true }).take).toBe(false);
  });

  it('lets the responsible, a PO/SM or an admin release', () => {
    const assigned = task({ responsible: other });
    expect(taskActions(assigned, running, member).release).toBe(false);
    expect(taskActions(assigned, running, manager).release).toBe(true);
    expect(taskActions(assigned, running, { ...member, admin: true }).release).toBe(true);
    const doneHeld = task({ state: 'DONE', responsible: other });
    expect(taskActions(doneHeld, running, manager).release).toBe(false);
  });

  it('restricts deletion of done tasks to PO/SM', () => {
    expect(taskActions(task({ responsible: mine }), running, member).remove).toBe(true);
    const done = task({ state: 'DONE', responsible: mine });
    expect(taskActions(done, running, member).remove).toBe(false);
    expect(taskActions(task({ state: 'DONE' }), running, manager).remove).toBe(true);
    const foreign = task({ responsible: other, creator: other });
    expect(taskActions(foreign, running, member).remove).toBe(false);
  });
});

describe('drop rules', () => {
  const all = taskActions(task(), running, manager);
  const none = taskActions(task(), running, { ...member, write: false });
  const todo = { row: 'story-10', column: 1, state: 'TODO' as const };
  const doing = { row: 'story-10', column: 2, state: 'IN_PROGRESS' as const };
  const testing = { row: 'story-10', column: 3, state: 'IN_PROGRESS' as const };

  const story11 = { row: 'story-11', column: 2, state: 'IN_PROGRESS' as const, storyId: 11 };
  const urgent = { row: 'URGENT', column: 1, state: 'TODO' as const, lane: 'URGENT' as const };

  it('allows moving between columns of the same row', () => {
    expect(canDropTask(all, todo, doing)).toBe(true);
    expect(canDropTask(all, doing, testing)).toBe(true);
    expect(canDropTask(none, todo, doing)).toBe(false);
  });

  it('allows moving to another story row or to a lane, even in the same column', () => {
    expect(canDropTask(all, todo, story11)).toBe(true);
    expect(canDropTask(all, todo, urgent)).toBe(true);
    expect(canDropTask(all, urgent, { ...todo, row: 'story-11', storyId: 11 })).toBe(true);
    expect(canDropTask(all, urgent, { ...urgent, row: 'RECURRENT', lane: 'RECURRENT' })).toBe(true);
    expect(canDropTask(none, todo, story11)).toBe(false);
  });

  it('refuses done stories as target and as source, and rows without a known target', () => {
    expect(canDropTask(all, todo, { ...story11, storyDone: true })).toBe(false);
    expect(canDropTask(all, { ...todo, storyDone: true }, urgent)).toBe(false);
    expect(canDropTask(all, { ...todo, storyDone: true }, doing)).toBe(true);
    expect(canDropTask(all, todo, { row: 'story-11', column: 2, state: 'IN_PROGRESS' })).toBe(
      false,
    );
  });

  it('allows reordering inside a column when ranking is permitted', () => {
    expect(canDropTask(all, todo, todo)).toBe(true);
    expect(canDropTask(none, todo, todo)).toBe(false);
  });

  it('builds the state or rank action from the drop index', () => {
    expect(dropTaskAction(all, todo, doing, 2)).toEqual({
      type: 'state',
      state: 'IN_PROGRESS',
      column: 2,
      rank: 3,
    });
    expect(dropTaskAction(all, todo, todo, 0)).toEqual({ type: 'rank', rank: 1 });
    expect(dropTaskAction(none, todo, doing, 0)).toBeNull();
  });

  it('builds a relocation into a story row or a lane', () => {
    expect(dropTaskAction(all, todo, story11, 1)).toEqual({
      type: 'relocate',
      state: 'IN_PROGRESS',
      column: 2,
      rank: 2,
      storyId: 11,
    });
    expect(dropTaskAction(all, todo, urgent, 0)).toEqual({
      type: 'relocate',
      state: 'TODO',
      column: 1,
      rank: 1,
      lane: 'URGENT',
    });
    expect(dropTaskAction(all, todo, { ...story11, storyDone: true }, 0)).toBeNull();
  });

  it('lists the other open rows as move targets, none from a done story', () => {
    const rows = [
      { key: 'URGENT', label: 'u', lane: 'URGENT' as const, storyDone: false },
      { key: 'story-10', label: 's10', storyId: 10, storyDone: false },
      { key: 'story-11', label: 's11', storyId: 11, storyDone: true },
      { key: 'story-12', label: 's12', storyId: 12, storyDone: false },
    ];
    expect(rowMoveTargets(rows, 'story-10').map((row) => row.key)).toEqual(['URGENT', 'story-12']);
    expect(rowMoveTargets(rows, 'URGENT').map((row) => row.key)).toEqual(['story-10', 'story-12']);
    expect(rowMoveTargets(rows, 'story-11')).toEqual([]);
    expect(rowMoveTargets(rows, 'unknown')).toEqual([]);
  });

  it('applies a move to the task at once', () => {
    const tasks = [task({ id: 1, storyId: 10 }), task({ id: 2, storyId: 10 })];
    const lane = applyMove(tasks, tasks[0], {
      type: 'relocate',
      state: 'TODO',
      column: 1,
      rank: 1,
      lane: 'URGENT',
    });
    expect(lane[0]).toMatchObject({ storyId: null, type: 'URGENT', state: 'TODO', columnId: 1 });
    expect(lane[1]).toBe(tasks[1]);
    const story = applyMove(lane, lane[0], {
      type: 'relocate',
      state: 'DONE',
      column: 3,
      rank: 2,
      storyId: 12,
    });
    expect(story[0]).toMatchObject({ storyId: 12, type: 'STORY', state: 'DONE', columnId: 3 });
    expect(
      applyMove(tasks, tasks[0], { type: 'state', state: 'DONE', column: 3, rank: 1 })[0],
    ).toMatchObject({ storyId: 10, state: 'DONE' });
  });

  it('lists the other columns as move targets', () => {
    const columns = [1, 2, 3].map((id) => ({
      id,
      board: 'SCRUM' as const,
      name: `c${id}`,
      category: 'TODO' as const,
      position: id,
      wipLimit: null,
    }));
    expect(moveTargets(columns, columns[0], all).map((column) => column.id)).toEqual([2, 3]);
    expect(moveTargets(columns, columns[0], none)).toEqual([]);
  });
});

describe('helpers', () => {
  it('keys rows by story or by sprint task type', () => {
    expect(rowKeyOf(task({ storyId: 10 }))).toBe('story-10');
    expect(rowKeyOf(task({ storyId: null, type: 'URGENT' }))).toBe('URGENT');
  });

  it('allows task creation unless the sprint or story is done', () => {
    expect(canCreateTask('IN_PROGRESS', 'IN_PROGRESS', true)).toBe(true);
    expect(canCreateTask('WAIT', null, true)).toBe(true);
    expect(canCreateTask('DONE', null, true)).toBe(false);
    expect(canCreateTask('IN_PROGRESS', 'DONE', true)).toBe(false);
    expect(canCreateTask('IN_PROGRESS', null, false)).toBe(false);
    expect(canCreateTask(null, null, true)).toBe(false);
  });

  it('lets a story outside any sprint take tasks until it is done', () => {
    expect(canCreateStoryTask(null, 'SUGGESTED', true)).toBe(true);
    expect(canCreateStoryTask('WAIT', 'PLANNED', true)).toBe(true);
    expect(canCreateStoryTask(null, 'DONE', true)).toBe(false);
    expect(canCreateStoryTask('DONE', 'IN_PROGRESS', true)).toBe(false);
    expect(canCreateStoryTask(null, 'ACCEPTED', false)).toBe(false);
  });

  it('grants edits but no state change to a task outside any sprint', () => {
    const actions = taskActions(
      task({ sprintId: null }),
      { sprintState: null, storyState: 'ACCEPTED' },
      {
        userId: 1,
        write: true,
        poOrSm: false,
        admin: false,
      },
    );
    expect(actions.edit).toBe(true);
    expect(actions.take).toBe(true);
    expect(actions.changeState).toBe(false);
  });

  it('computes the burn progress', () => {
    expect(remainingProgress(20, 5)).toBe(75);
    expect(remainingProgress(null, null)).toBe(0);
    expect(remainingProgress(10, 15)).toBe(0);
  });

  it('renumbers ranks following the given order', () => {
    const a = task({ id: 1, rank: 1 });
    const b = task({ id: 2, rank: 2 });
    const c = task({ id: 3, rank: 1 });
    expect(applyRanks([a, b, c], [b, a]).map((t) => [t.id, t.rank])).toEqual([
      [1, 2],
      [2, 1],
      [3, 1],
    ]);
  });
});

describe('filterTasks', () => {
  const mine = task({
    id: 1,
    responsible: { id: 7, username: 'me', firstName: 'M', lastName: 'E' },
  });
  const free = task({ id: 2, responsible: null });
  const blocked = task({ id: 3, responsible: null, blocked: true });
  const all = [mine, free, blocked];

  it('keeps every task, mine, free or blocked ones', () => {
    expect(filterTasks(all, 'ALL', 7)).toEqual(all);
    expect(filterTasks(all, 'MINE', 7)).toEqual([mine]);
    expect(filterTasks(all, 'FREE', 7)).toEqual([free, blocked]);
    expect(filterTasks(all, 'BLOCKED', 7)).toEqual([blocked]);
  });
});

describe('searchTasks', () => {
  const login = task({ id: 1, uid: 12, name: 'Login form' });
  const logout = task({ id: 2, uid: 3, name: 'Logout' });
  const upgrade = task({ id: 3, uid: 4, name: 'Upgrade to 3.0' });

  it('matches a part of the name or the whole number, with or without #', () => {
    expect(searchTasks([login, logout], '  ')).toEqual([login, logout]);
    expect(searchTasks([login, logout], 'LOG')).toEqual([login, logout]);
    expect(searchTasks([login, logout], 'form')).toEqual([login]);
    expect(searchTasks([login, logout], '#3')).toEqual([logout]);
    expect(searchTasks([login, logout], '1')).toEqual([]);
    expect(searchTasks([logout, upgrade], '3')).toEqual([logout, upgrade]);
    expect(searchTasks([logout, upgrade], '#3')).toEqual([logout]);
    expect(searchTasks([logout, upgrade], '#')).toEqual([logout, upgrade]);
  });
});

describe('doneTasksFolded', () => {
  it('folds five done tasks or the tasks of a done story while the sprint runs', () => {
    expect(doneTasksFolded('DONE', 5, 'IN_PROGRESS', 'IN_PROGRESS', false)).toBe(true);
    expect(doneTasksFolded('DONE', 4, 'IN_PROGRESS', 'IN_PROGRESS', false)).toBe(false);
    expect(doneTasksFolded('DONE', 1, 'IN_PROGRESS', 'DONE', false)).toBe(true);
    expect(doneTasksFolded('DONE', 5, 'IN_PROGRESS', null, true)).toBe(false);
    expect(doneTasksFolded('DONE', 5, 'DONE', null, false)).toBe(false);
    expect(doneTasksFolded('IN_PROGRESS', 9, 'IN_PROGRESS', null, false)).toBe(false);
  });
});
