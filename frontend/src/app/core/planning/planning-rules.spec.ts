// SPDX-License-Identifier: AGPL-3.0-only
import { release, sprint, story } from '../backlog/testing';
import {
  PlanTarget,
  ReleaseContext,
  canDropStory,
  dropAction,
  planningProgress,
  releaseActions,
  remainingDays,
  sprintActions,
  NO_SPRINT_ACTIONS,
  sprintCountdown,
  sprintShortcut,
  storyPlanActions,
  autoPlanMiss,
} from './planning-rules';

const backlog: PlanTarget = { kind: 'backlog' };
const target = (overrides = {}): PlanTarget => ({ kind: 'sprint', sprint: sprint(overrides) });

function context(overrides: Partial<ReleaseContext> = {}): ReleaseContext {
  return { releases: [], sprints: [], inProgressSprintId: null, ...overrides };
}

describe('releaseActions', () => {
  it('offers nothing to a user who cannot plan', () => {
    const actions = releaseActions(release(), false, context());
    expect(Object.values(actions).some(Boolean)).toBe(false);
  });

  it('lets a WAIT release be edited, deleted and activated when it is the first', () => {
    const r = release();
    const actions = releaseActions(r, true, context({ releases: [r] }));
    expect(actions).toMatchObject({ edit: true, delete: true, activate: true, close: false });
    expect(actions.createSprint).toBe(true);
  });

  it('requires the previous release to be DONE and no other IN_PROGRESS to activate', () => {
    const first = release({ id: 1, state: 'IN_PROGRESS' });
    const second = release({ id: 2, orderNumber: 2 });
    expect(releaseActions(second, true, context({ releases: [first, second] })).activate).toBe(
      false,
    );
    const closed = { ...first, state: 'DONE' as const };
    expect(releaseActions(second, true, context({ releases: [closed, second] })).activate).toBe(
      true,
    );
  });

  it('closes an IN_PROGRESS release only when all its sprints are DONE', () => {
    const r = release({ state: 'IN_PROGRESS' });
    const open = sprint({ state: 'WAIT' });
    expect(releaseActions(r, true, context({ releases: [r], sprints: [open] })).close).toBe(false);
    const done = sprint({ state: 'DONE' });
    const actions = releaseActions(r, true, context({ releases: [r], sprints: [done] }));
    expect(actions).toMatchObject({ close: true, delete: false, activate: false });
  });

  it('uses the open sprint count of a release whose sprints are not loaded', () => {
    const selected = release({ id: 1, state: 'DONE' });
    const other = release({ id: 2, orderNumber: 2, state: 'IN_PROGRESS', openSprintCount: 1 });
    const loaded = context({ releases: [selected, other], sprints: [sprint({ state: 'DONE' })] });
    expect(releaseActions(other, true, loaded).close).toBe(false);
    const finished = { ...other, openSprintCount: 0 };
    expect(
      releaseActions(finished, true, { ...loaded, releases: [selected, finished] }).close,
    ).toBe(true);
  });

  it('auto plans a release with a waiting sprint and unplans one holding unfinished stories', () => {
    const r = release({ state: 'IN_PROGRESS' });
    const running = sprint({ id: 1, state: 'IN_PROGRESS', storyCount: 3, doneStoryCount: 0 });
    const empty = sprint({ id: 2, orderNumber: 2, state: 'WAIT', storyCount: 0 });
    const actions = releaseActions(r, true, context({ releases: [r], sprints: [running, empty] }));
    expect(actions).toMatchObject({ autoPlan: true, unplanAll: false });
    const planned = { ...empty, storyCount: 2, doneStoryCount: 0 };
    expect(
      releaseActions(r, true, context({ releases: [r], sprints: [running, planned] })).unplanAll,
    ).toBe(true);
    expect(releaseActions(r, true, context({ releases: [r], sprints: [running] }))).toMatchObject({
      autoPlan: false,
      unplanAll: false,
    });
    const done = release({ state: 'DONE' });
    expect(
      releaseActions(done, true, context({ releases: [done], sprints: [planned] })),
    ).toMatchObject({ autoPlan: false, unplanAll: false });
  });

  it('reopens a DONE release when the next one is absent or WAIT', () => {
    const done = release({ state: 'DONE' });
    expect(releaseActions(done, true, context({ releases: [done] }))).toMatchObject({
      reopen: true,
      createSprint: false,
      generateSprints: false,
    });
    const next = release({ id: 2, orderNumber: 2, state: 'IN_PROGRESS' });
    expect(releaseActions(done, true, context({ releases: [done, next] })).reopen).toBe(false);
  });
});

describe('sprintActions', () => {
  const inProgressRelease = release({ state: 'IN_PROGRESS' });

  it('activates the first WAIT sprint when none is in progress', () => {
    const s = sprint();
    expect(sprintActions(s, inProgressRelease, true, context({ sprints: [s] }))).toMatchObject({
      activate: true,
      delete: true,
      close: false,
    });
  });

  it('refuses activation while another sprint runs or the previous one is not DONE', () => {
    const first = sprint({ id: 1, state: 'WAIT' });
    const second = sprint({ id: 2, orderNumber: 2 });
    expect(
      sprintActions(second, inProgressRelease, true, context({ sprints: [first, second] }))
        .activate,
    ).toBe(false);
    const ctx = context({ sprints: [{ ...first, state: 'DONE' }, second], inProgressSprintId: 7 });
    expect(sprintActions(second, inProgressRelease, true, ctx).activate).toBe(false);
  });

  it('closes an IN_PROGRESS sprint and reopens a DONE one', () => {
    const running = sprint({ state: 'IN_PROGRESS' });
    expect(
      sprintActions(running, inProgressRelease, true, context({ sprints: [running] })),
    ).toMatchObject({ close: true, delete: false });
    const done = sprint({ state: 'DONE' });
    expect(sprintActions(done, inProgressRelease, true, context({ sprints: [done] })).reopen).toBe(
      true,
    );
    expect(
      sprintActions(done, release({ state: 'DONE' }), true, context({ sprints: [done] })).reopen,
    ).toBe(false);
  });

  it('auto plans a waiting sprint only', () => {
    const states = ['WAIT', 'IN_PROGRESS', 'DONE'] as const;
    const autoPlan = states.map((state) => {
      const s = sprint({ state });
      return sprintActions(s, inProgressRelease, true, context({ sprints: [s] })).autoPlan;
    });
    expect(autoPlan).toEqual([true, false, false]);
  });

  it('unplans all only a sprint that is not done and holds unfinished stories', () => {
    const actionsOf = (s: ReturnType<typeof sprint>) =>
      sprintActions(s, inProgressRelease, true, context({ sprints: [s] })).unplanAll;
    expect(actionsOf(sprint({ storyCount: 2, doneStoryCount: 0 }))).toBe(true);
    expect(actionsOf(sprint({ state: 'IN_PROGRESS', storyCount: 2, doneStoryCount: 1 }))).toBe(
      true,
    );
    expect(actionsOf(sprint({ state: 'IN_PROGRESS', storyCount: 2, doneStoryCount: 2 }))).toBe(
      false,
    );
    expect(actionsOf(sprint({ storyCount: 0, doneStoryCount: 0 }))).toBe(false);
    expect(actionsOf(sprint({ state: 'DONE', storyCount: 3, doneStoryCount: 1 }))).toBe(false);
  });

  it('offers nothing without the planning role', () => {
    const s = sprint();
    const actions = sprintActions(s, inProgressRelease, false, context({ sprints: [s] }));
    expect(Object.values(actions).some(Boolean)).toBe(false);
  });
});

describe('storyPlanActions', () => {
  const running = sprint({ state: 'IN_PROGRESS' });

  it('allows planning an ESTIMATED story from the backlog only', () => {
    expect(storyPlanActions(story({ state: 'ESTIMATED' }), null, true).plan).toBe(true);
    expect(storyPlanActions(story({ state: 'ACCEPTED' }), null, true).plan).toBe(false);
    expect(storyPlanActions(story({ state: 'ESTIMATED' }), null, false).plan).toBe(false);
  });

  it('allows moving, unplanning and ranking open stories of a non-DONE sprint', () => {
    const actions = storyPlanActions(story({ state: 'PLANNED' }), sprint(), true);
    expect(actions).toMatchObject({ plan: true, unplan: true, rank: true, done: false });
    const frozen = storyPlanActions(story({ state: 'PLANNED' }), sprint({ state: 'DONE' }), true);
    expect(frozen.unplan).toBe(false);
  });

  it('shows done and undone only in an IN_PROGRESS sprint', () => {
    expect(storyPlanActions(story({ state: 'IN_PROGRESS' }), running, true).done).toBe(true);
    expect(storyPlanActions(story({ state: 'DONE' }), running, true)).toMatchObject({
      undone: true,
      rank: false,
      unplan: false,
    });
    expect(storyPlanActions(story({ state: 'IN_PROGRESS' }), sprint(), true).done).toBe(false);
  });
});

describe('drop rules', () => {
  it('allows ESTIMATED stories from the backlog into a non-DONE sprint', () => {
    const s = story({ state: 'ESTIMATED' });
    expect(canDropStory(s, backlog, target(), true)).toBe(true);
    expect(canDropStory(s, backlog, target({ state: 'DONE' }), true)).toBe(false);
    expect(canDropStory(story({ state: 'ACCEPTED' }), backlog, target(), true)).toBe(false);
    expect(canDropStory(s, backlog, target(), false)).toBe(false);
  });

  it('allows unplanning to the backlog but not from a DONE sprint or a DONE story', () => {
    const planned = story({ state: 'PLANNED' });
    expect(canDropStory(planned, target(), backlog, true)).toBe(true);
    expect(canDropStory(planned, target({ state: 'DONE' }), backlog, true)).toBe(false);
    const done = story({ state: 'DONE' });
    expect(canDropStory(done, target({ state: 'IN_PROGRESS' }), backlog, true)).toBe(false);
    expect(canDropStory(story({ state: 'ESTIMATED' }), backlog, backlog, true)).toBe(false);
  });

  it('allows moving between non-DONE sprints and reordering inside one', () => {
    const planned = story({ state: 'PLANNED' });
    expect(canDropStory(planned, target({ id: 1 }), target({ id: 2 }), true)).toBe(true);
    expect(canDropStory(planned, target({ id: 1 }), target({ id: 1 }), true)).toBe(true);
    const done = story({ state: 'DONE' });
    expect(canDropStory(done, target({ id: 1 }), target({ id: 1 }), true)).toBe(false);
  });

  // Legacy sprintBacklogCtrl: any sprint list accepts a story while the target is not DONE.
  it('moves a story in progress from the running sprint to a later one, never into a DONE one', () => {
    const started = story({ state: 'IN_PROGRESS' });
    const running = target({ id: 1, state: 'IN_PROGRESS' });
    expect(canDropStory(started, running, target({ id: 2, state: 'WAIT' }), true)).toBe(true);
    expect(canDropStory(started, running, target({ id: 3, state: 'DONE' }), true)).toBe(false);
    expect(dropAction(started, running, target({ id: 2 }), 0, true)).toEqual({
      type: 'plan',
      sprintId: 2,
      rank: 1,
    });
  });

  it('maps drops to plan, unplan and rank actions with one-based ranks', () => {
    const estimated = story({ state: 'ESTIMATED' });
    expect(dropAction(estimated, backlog, target({ id: 4 }), 2, true)).toEqual({
      type: 'plan',
      sprintId: 4,
      rank: 3,
    });
    const planned = story({ state: 'PLANNED' });
    expect(dropAction(planned, target({ id: 4 }), backlog, 0, true)).toEqual({ type: 'unplan' });
    expect(dropAction(planned, target({ id: 4 }), target({ id: 4 }), 1, true)).toEqual({
      type: 'rank',
      sprintId: 4,
      rank: 2,
    });
    expect(dropAction(planned, target({ id: 4 }), target({ id: 5 }), 0, true)).toEqual({
      type: 'plan',
      sprintId: 5,
      rank: 1,
    });
    expect(dropAction(estimated, backlog, target({ state: 'DONE' }), 0, true)).toBeNull();
  });
});

describe('helpers', () => {
  it('computes a bounded planning progress', () => {
    expect(planningProgress(5, 10)).toBe(50);
    expect(planningProgress(15, 10)).toBe(100);
    expect(planningProgress(null, 0)).toBe(0);
  });

  it('counts the days until the end date', () => {
    expect(remainingDays('2026-01-10', new Date(2026, 0, 7, 15))).toBe(3);
    expect(remainingDays('2026-01-05', new Date(2026, 0, 7))).toBe(-2);
  });
});

describe('sprintCountdown', () => {
  const today = new Date(2026, 0, 7, 9);

  it('counts down to the planned start of a sprint started early', () => {
    expect(sprintCountdown('2026-01-10', '2026-01-24', today)).toEqual({
      key: 'planning.sprints.startsIn',
      days: 3,
    });
  });

  it('counts the days left once the start date is reached', () => {
    expect(sprintCountdown('2026-01-07', '2026-01-08', today)).toEqual({
      key: 'planning.sprints.daysLeft',
      days: 1,
    });
  });

  it('counts the days overdue after the end date', () => {
    expect(sprintCountdown('2025-12-20', '2026-01-05', today)).toEqual({
      key: 'planning.sprints.overdue',
      days: 2,
    });
  });
});

describe('sprintShortcut', () => {
  const today = new Date(2026, 0, 10);
  const can = { ...NO_SPRINT_ACTIONS, edit: true, delete: true, autoPlan: true };

  it('is Stop for a running sprint', () => {
    expect(
      sprintShortcut(sprint({ state: 'IN_PROGRESS' }), { ...can, close: true }, true, today),
    ).toBe('close');
  });

  it('is Plan for a waiting sprint, Activate once it holds stories or its start has come', () => {
    const empty = sprint({ startDate: '2026-02-01', storyCount: 0 });
    const actions = { ...can, activate: true };
    expect(sprintShortcut(empty, actions, true, today)).toBe('planStories');
    expect(sprintShortcut({ ...empty, storyCount: 2 }, actions, true, today)).toBe('activate');
    expect(sprintShortcut({ ...empty, startDate: '2026-01-10' }, actions, true, today)).toBe(
      'activate',
    );
    expect(sprintShortcut({ ...empty, storyCount: 2 }, can, true, today)).toBe('planStories');
  });

  it('is Reactivate for a done sprint that may reopen, else the task board', () => {
    const done = sprint({ state: 'DONE' });
    expect(sprintShortcut(done, { ...can, reopen: true }, false, today)).toBe('reopen');
    expect(sprintShortcut(done, can, false, today)).toBe('taskBoard');
    expect(sprintShortcut(sprint(), NO_SPRINT_ACTIONS, false, today)).toBe('taskBoard');
  });
});

describe('autoPlanMiss', () => {
  it('names an empty backlog first, then a release without waiting sprint, else full sprints', () => {
    expect(autoPlanMiss(0, 0)).toBe('noEstimated');
    expect(autoPlanMiss(0, 2)).toBe('noEstimated');
    expect(autoPlanMiss(3, 0)).toBe('noWaiting');
    expect(autoPlanMiss(3, 1)).toBe('full');
  });
});
