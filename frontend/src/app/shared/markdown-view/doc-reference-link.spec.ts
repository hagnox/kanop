// SPDX-License-Identifier: AGPL-3.0-only
import { docReference } from '../../core/docs/testing';
import { docReferenceLink } from './doc-reference-link';

describe('docReferenceLink', () => {
  it('opens a story in the backlog, a feature in its window and a page in the docs', () => {
    expect(docReferenceLink(docReference())).toEqual({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 7 },
    });
    expect(docReferenceLink(docReference({ type: 'FEATURE', reference: 'KAN-F3' }))).toEqual({
      commands: ['/projects', 'KAN', 'features'],
      queryParams: { feature: 7 },
    });
    expect(docReferenceLink(docReference({ type: 'DOC_PAGE', reference: 'KAN-D4' }))).toEqual({
      commands: ['/projects', 'KAN', 'docs', 7],
      queryParams: {},
    });
  });

  it('opens a task of a Kanban project on the Kanban board while its story is there', () => {
    const task = docReference({
      type: 'TASK',
      reference: 'KAN-T5',
      projectType: 'KANBAN',
      storyId: 3,
      storyState: 'IN_PROGRESS',
    });
    expect(docReferenceLink(task)).toEqual({
      commands: ['/projects', 'KAN', 'kanban'],
      queryParams: { task: 7 },
    });
  });

  it('opens a task of a Kanban story not on the board in the Tasks tab of its story', () => {
    const task = docReference({
      type: 'TASK',
      reference: 'KAN-T5',
      projectType: 'KANBAN',
      storyId: 3,
      storyState: 'SUGGESTED',
    });
    expect(docReferenceLink(task)).toEqual({
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 3, tab: 'tasks' },
    });
  });

  it('opens a sprint task of a Scrum project on the task board', () => {
    const task = docReference({ type: 'TASK', reference: 'KAN-T5', storyId: 3, sprintId: 9 });
    expect(docReferenceLink(task)).toEqual({
      commands: ['/projects', 'KAN', 'board'],
      queryParams: { task: 7 },
    });
  });
});
