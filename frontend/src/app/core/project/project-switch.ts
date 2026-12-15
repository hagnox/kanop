// SPDX-License-Identifier: AGPL-3.0-only
import { ProjectType, projectTypeOf } from '../../model/project';
import { tabsOf } from './project-tabs';

/** Window of a project page url (`/projects/KAN/board?sprint=S3` -> `board`), else null. */
export function projectPageOf(url: string): string | null {
  const match = /^\/projects\/[^/?#]+\/([^/?#]+)/.exec(url);
  return match ? match[1] : null;
}

/**
 * Url of the same window in another project, so switching project keeps the user where they are
 * (task board stays task board). Item state (open story, tab, sprint) belongs to the old project
 * and is dropped. A window the target type lacks (task board in a Kanban project) falls back to
 * the project home.
 */
export function switchProjectUrl(
  url: string,
  target: { pkey: string; type?: ProjectType },
): string {
  const page = projectPageOf(url);
  const kept = tabsOf(projectTypeOf(target)).some((tab) => tab.id === page);
  return kept ? `/projects/${target.pkey}/${page}` : `/projects/${target.pkey}`;
}
