// SPDX-License-Identifier: AGPL-3.0-only
import { Params } from '@angular/router';
import { BacklogView, StoryFilters } from '../../model/backlog';
import { STORY_PARAM, TAB_PARAM } from '../details/detail-link';
import { ProjectRef } from '../project/project-ref';
import { BACKLOG_VIEW_PARAM, backlogFilterQuery } from './story-filters';

/**
 * What a link to the backlog opens: stories matching `filters` (in every view unless `view` says
 * otherwise), a view, a story in the details panel on one of its tabs.
 */
export interface BacklogTarget {
  readonly filters?: Partial<StoryFilters>;
  readonly view?: BacklogView;
  readonly story?: number;
  readonly tab?: string;
}

export interface BacklogLink {
  readonly commands: (string | number)[];
  readonly queryParams: Params;
}

/** The one way to link to a project's backlog, so every link opens it the same way. */
export function backlogLink(project: ProjectRef, target: BacklogTarget = {}): BacklogLink {
  const queryParams: Params = target.filters ? backlogFilterQuery(target.filters) : {};
  if (target.view !== undefined) {
    // The sandbox is the backlog page's default view, never written in its URL.
    if (target.view === 'sandbox') {
      delete queryParams[BACKLOG_VIEW_PARAM];
    } else {
      queryParams[BACKLOG_VIEW_PARAM] = target.view;
    }
  }
  if (target.story !== undefined) {
    queryParams[STORY_PARAM] = target.story;
    if (target.tab !== undefined) {
      queryParams[TAB_PARAM] = target.tab;
    }
  }
  return { commands: ['/projects', project, 'backlog'], queryParams };
}
