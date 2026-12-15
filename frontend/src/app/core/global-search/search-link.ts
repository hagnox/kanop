// SPDX-License-Identifier: AGPL-3.0-only
import { Params } from '@angular/router';
import { onKanbanBoard } from '../../model/backlog';
import { SearchHit } from '../../model/search';
import { spaceHome } from '../docs/space-path';
import { backlogLink } from '../backlog/backlog-link';
import { FEATURE_PARAM, TASK_PARAM } from '../details/detail-link';

/** The tab of the story details listing its tasks (`STORY_TABS`). */
export const STORY_TASKS_TAB = 'tasks';

export interface SearchLink {
  commands: (string | number)[];
  queryParams: Params;
}

/**
 * The page and details link (U.11) that show a search result: a story in the backlog (any state,
 * as the mail links), a feature in the features window, a task on the board that shows it, else
 * in the Tasks tab of its story, a documentation page in the docs of its project or space.
 */
export function searchLink(hit: SearchHit): SearchLink {
  if (hit.spaceKey) {
    return { commands: [...spaceHome(hit.spaceKey), hit.id], queryParams: {} };
  }
  const project = ['/projects', hit.projectKey ?? ''];
  switch (hit.type) {
    case 'STORY':
      return backlogLink(hit.projectKey ?? '', { story: hit.id });
    case 'FEATURE':
      return { commands: [...project, 'features'], queryParams: { [FEATURE_PARAM]: hit.id } };
    case 'TASK':
      return taskLink(hit);
    case 'DOC_PAGE':
      return { commands: [...project, 'docs', hit.id], queryParams: {} };
  }
}

/** What tells which screen shows a task: a search result or a page's cited task. */
export type TaskLocation = Pick<
  SearchHit,
  'id' | 'projectKey' | 'projectType' | 'storyId' | 'storyState' | 'sprintId'
>;

/**
 * A task on the board that shows it (the Scrum task board of its sprint, the Kanban board while
 * its story is on it), else in the Tasks tab of its story.
 */
export function taskLink(hit: TaskLocation): SearchLink {
  const project = ['/projects', hit.projectKey ?? ''];
  const onTaskBoard = hit.projectType === 'SCRUM' && hit.sprintId !== null;
  const onKanban =
    hit.projectType === 'KANBAN' &&
    hit.storyState !== null &&
    onKanbanBoard({ sprintId: hit.sprintId, state: hit.storyState });
  if (onTaskBoard || onKanban || hit.storyId === null) {
    return {
      commands: [...project, onKanban ? 'kanban' : 'board'],
      queryParams: { [TASK_PARAM]: hit.id },
    };
  }
  return backlogLink(hit.projectKey ?? '', { story: hit.storyId, tab: STORY_TASKS_TAB });
}
