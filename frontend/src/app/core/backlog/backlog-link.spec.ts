// SPDX-License-Identifier: AGPL-3.0-only
import { backlogLink } from './backlog-link';

describe('backlogLink', () => {
  it('opens the backlog page of the project', () => {
    expect(backlogLink('KAN')).toEqual({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: {},
    });
  });

  it('opens a story in the details panel, on a tab', () => {
    expect(backlogLink(7, { story: 12, tab: 'tasks' }).queryParams).toEqual({
      story: 12,
      tab: 'tasks',
    });
  });

  it('shows every story matching the filters', () => {
    expect(backlogLink('KAN', { filters: { actorId: 3 } }).queryParams).toEqual({
      view: 'all',
      actor: 3,
    });
  });

  it('keeps the view asked for, leaving out the default sandbox', () => {
    expect(backlogLink('KAN', { filters: { tag: 'ux' }, view: 'done' }).queryParams).toEqual({
      view: 'done',
      tag: 'ux',
    });
    expect(backlogLink('KAN', { filters: { tag: 'ux' }, view: 'sandbox' }).queryParams).toEqual({
      tag: 'ux',
    });
  });
});
