// SPDX-License-Identifier: AGPL-3.0-only
import { Release, Sprint } from '../../model/planning';

/** Sprint ids of one release, for a grouped select (`tui-data-list-wrapper` items and labels). */
export interface SprintGroup {
  label: string;
  ids: number[];
}

/** Groups in the order the sprints come in; a release that is not loaded gets an empty label. */
export function groupSprintsByRelease(
  sprints: readonly Sprint[],
  releases: readonly Pick<Release, 'id' | 'name'>[],
): SprintGroup[] {
  const groups = new Map<number, number[]>();
  for (const sprint of sprints) {
    groups.set(sprint.releaseId, [...(groups.get(sprint.releaseId) ?? []), sprint.id]);
  }
  return [...groups.entries()].map(([releaseId, ids]) => ({
    label: releases.find((release) => release.id === releaseId)?.name ?? '',
    ids,
  }));
}
