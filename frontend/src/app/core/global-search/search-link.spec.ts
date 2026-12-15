// SPDX-License-Identifier: AGPL-3.0-only
import { SearchHit } from '../../model/search';
import { STORY_TABS } from '../../pages/projects/story-detail/story-detail';
import { STORY_TASKS_TAB, searchLink, taskLink } from './search-link';
import { searchHit } from './testing';

describe('searchLink', () => {
  it('opens a story in the backlog of its project, whatever its state', () => {
    expect(searchLink(searchHit({ type: 'STORY', id: 7, projectId: 3, state: 'DONE' }))).toEqual({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 7 },
    });
  });

  it('opens a feature in the features window', () => {
    expect(searchLink(searchHit({ type: 'FEATURE', id: 4, projectId: 3 }))).toEqual({
      commands: ['/projects', 'KAN', 'features'],
      queryParams: { feature: 4 },
    });
  });

  it('opens a documentation page in the docs of its project', () => {
    expect(searchLink(searchHit({ type: 'DOC_PAGE', id: 8, projectId: 3 }))).toEqual({
      commands: ['/projects', 'KAN', 'docs', 8],
      queryParams: {},
    });
  });

  it('opens a page of a documentation space in that space', () => {
    const hit = searchHit({ type: 'DOC_PAGE', id: 9, projectId: null, projectKey: null });
    expect(searchLink({ ...hit, spaceId: 3, spaceKey: 'HB' })).toEqual({
      commands: ['/spaces', 'HB', 9],
      queryParams: {},
    });
  });

  it('opens a Scrum task of a sprint on the task board, which selects its sprint', () => {
    const hit = task({ projectType: 'SCRUM', sprintId: 9, storyId: 5, storyState: 'IN_PROGRESS' });
    expect(searchLink(hit)).toEqual({
      commands: ['/projects', 'KAN', 'board'],
      queryParams: { task: 11 },
    });
  });

  it('opens a Scrum task of a story not planned yet in the Tasks tab of its story', () => {
    const hit = task({ projectType: 'SCRUM', sprintId: null, storyId: 5, storyState: 'ESTIMATED' });
    expect(searchLink(hit)).toEqual({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 5, tab: 'tasks' },
    });
  });

  it('opens a Kanban task on the Kanban board while its story is on it', () => {
    const hit = task({ projectType: 'KANBAN', sprintId: null, storyId: 5, storyState: 'ACCEPTED' });
    expect(searchLink(hit)).toEqual({
      commands: ['/projects', 'KAN', 'kanban'],
      queryParams: { task: 11 },
    });
  });

  it('opens a Kanban task of a story still in the sandbox in the Tasks tab of its story', () => {
    const hit = task({
      projectType: 'KANBAN',
      sprintId: null,
      storyId: 5,
      storyState: 'SUGGESTED',
    });
    expect(searchLink(hit).queryParams).toEqual({ story: 5, tab: 'tasks' });
  });

  it('uses a tab the story details have', () => {
    expect(STORY_TABS).toContain(STORY_TASKS_TAB);
  });
});

function task(patch: Partial<SearchHit>): SearchHit {
  return searchHit({ type: 'TASK', id: 11, projectId: 3, ...patch });
}
