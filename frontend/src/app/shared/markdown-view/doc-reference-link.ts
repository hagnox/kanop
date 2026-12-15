// SPDX-License-Identifier: AGPL-3.0-only
import { backlogLink } from '../../core/backlog/backlog-link';
import { FEATURE_PARAM } from '../../core/details/detail-link';
import { SearchLink, taskLink } from '../../core/global-search/search-link';
import { spacePath } from '../../core/docs/space-path';
import { projectKeyOf } from '../../core/project/project-ref';
import { DocReference } from '../../model/doc';

/**
 * The page that opens a cited item: a story in the backlog, a feature in the features window, a
 * task where a search result opens it (`taskLink`), a page in the project docs or in its
 * documentation space.
 */
export function docReferenceLink(reference: DocReference): SearchLink {
  if (reference.spaceId != null) {
    return { commands: [...spacePath(reference.reference), reference.id], queryParams: {} };
  }
  const projectKey = projectKeyOf(reference.reference);
  const project = ['/projects', projectKey];
  switch (reference.type) {
    case 'STORY':
      return backlogLink(projectKey, { story: reference.id });
    case 'FEATURE':
      return { commands: [...project, 'features'], queryParams: { [FEATURE_PARAM]: reference.id } };
    case 'TASK':
      return taskLink({ ...reference, projectKey });
    case 'DOC_PAGE':
      return { commands: [...project, 'docs', reference.id], queryParams: {} };
  }
}
