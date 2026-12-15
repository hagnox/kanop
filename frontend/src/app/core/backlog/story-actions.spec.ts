// SPDX-License-Identifier: AGPL-3.0-only
import { StoryMenuAction, StoryPermissions, storyActions, storyMenu } from './story-actions';
import { story } from './testing';

const none: StoryPermissions = {
  canWrite: true,
  productOwner: false,
  team: false,
  creator: false,
  scrum: true,
};

describe('storyActions', () => {
  it('lets the product owner accept a suggested story and edit it', () => {
    const actions = storyActions(story({ state: 'SUGGESTED' }), { ...none, productOwner: true });
    expect(actions).toEqual({
      edit: true,
      accept: true,
      returnToSandbox: false,
      estimate: false,
      delete: true,
      turnInto: true,
      split: true,
      copy: false,
      sprintMoves: true,
      moveToTop: false,
    });
  });

  it('offers return to sandbox and estimate on accepted and estimated stories', () => {
    for (const state of ['ACCEPTED', 'ESTIMATED'] as const) {
      const actions = storyActions(story({ state }), { ...none, productOwner: true });
      expect(actions.accept).toBe(false);
      expect(actions.returnToSandbox).toBe(true);
      expect(actions.estimate).toBe(true);
    }
  });

  it('lets team members estimate but not edit or accept', () => {
    const actions = storyActions(story({ state: 'ACCEPTED' }), { ...none, team: true });
    expect(actions).toEqual({
      edit: false,
      accept: false,
      returnToSandbox: false,
      estimate: true,
      delete: false,
      turnInto: false,
      split: false,
      copy: true,
      sprintMoves: true,
      moveToTop: false,
    });
  });

  it('lets the creator edit and delete only while suggested', () => {
    const suggested = storyActions(story({ state: 'SUGGESTED' }), { ...none, creator: true });
    expect(suggested.edit).toBe(true);
    expect(suggested.delete).toBe(true);
    expect(suggested.accept).toBe(false);
    const accepted = storyActions(story({ state: 'ACCEPTED' }), { ...none, creator: true });
    expect(accepted.edit).toBe(false);
    expect(accepted.delete).toBe(true);
  });

  it('blocks edit for done stories and delete once planned', () => {
    const po = { ...none, productOwner: true };
    expect(storyActions(story({ state: 'DONE' }), po).edit).toBe(false);
    for (const state of ['PLANNED', 'IN_PROGRESS', 'DONE'] as const) {
      const actions = storyActions(story({ state }), po);
      expect(actions.delete).toBe(false);
      expect(actions.estimate).toBe(false);
      expect(actions.returnToSandbox).toBe(false);
    }
    expect(storyActions(story({ state: 'PLANNED' }), po).edit).toBe(true);
  });

  it('offers nothing when the project is read only', () => {
    const actions = storyActions(story({ state: 'SUGGESTED' }), {
      canWrite: false,
      productOwner: true,
      team: true,
      creator: true,
      scrum: true,
    });
    expect(Object.values(actions).every((allowed) => !allowed)).toBe(true);
  });

  it('offers the sprint moves in a Scrum project only', () => {
    const planned = story({ state: 'PLANNED' });
    expect(storyActions(planned, none).sprintMoves).toBe(true);
    expect(storyActions(planned, { ...none, scrum: false }).sprintMoves).toBe(false);
  });
});

describe('storyMenu', () => {
  const menu = (...actions: StoryMenuAction[]) => storyMenu(new Set(actions));

  it('makes Mark as Done the shortcut of a story in progress, the rest in legacy order', () => {
    expect(menu('copy', 'unplan', 'done', 'shiftToNext', 'copyPermalink', 'moveToTop')).toEqual({
      primary: 'done',
      menu: ['shiftToNext', 'moveToTop', 'copy', 'copyPermalink', 'unplan'],
    });
  });

  it('shortcuts Mark as In progress on a done story and Shift to next on a planned one', () => {
    expect(menu('undone', 'copyPermalink').primary).toBe('undone');
    expect(menu('shiftToNext', 'unplan', 'copy').primary).toBe('shiftToNext');
  });

  it('shortcuts Estimate on an accepted story and Plan on an estimated one, like legacy', () => {
    const accepted = menu('delete', 'returnToSandbox', 'copyPermalink', 'estimate', 'moveToTop');
    expect(accepted).toEqual({
      primary: 'estimate',
      menu: ['moveToTop', 'copyPermalink', 'returnToSandbox', 'delete'],
    });
    expect(menu('estimate', 'plan', 'split', 'returnToSandbox').primary).toBe('plan');
  });

  it('falls back on the first entry in legacy order, a copy included', () => {
    expect(menu('createBranches', 'copyPermalink', 'copy', 'generateTasks')).toEqual({
      primary: 'copy',
      menu: ['copyPermalink', 'generateTasks', 'createBranches'],
    });
    expect(menu('copyPermalink')).toEqual({ primary: 'copyPermalink', menu: [] });
    expect(menu()).toEqual({ primary: null, menu: [] });
  });

  it('keeps Delete last, after the Kanop entries', () => {
    expect(menu('delete', 'createBranches', 'generateTasks', 'unplan', 'accept').menu).toEqual([
      'unplan',
      'generateTasks',
      'createBranches',
      'delete',
    ]);
  });

  it('shortcuts the accept of a suggested story before its conversions and delete', () => {
    expect(menu('delete', 'turnIntoTask', 'turnIntoFeature', 'accept')).toEqual({
      primary: 'accept',
      menu: ['turnIntoFeature', 'turnIntoTask', 'delete'],
    });
  });
});
