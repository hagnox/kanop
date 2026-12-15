// SPDX-License-Identifier: AGPL-3.0-only
/** Where doc pages live: a project id, or a documentation space. */
export type DocTarget = number | DocSpaceTarget;

export interface DocSpaceTarget {
  readonly space: number;
}

export function spaceTarget(spaceId: number): DocSpaceTarget {
  return { space: spaceId };
}

/** Same project or same space. */
export function sameTarget(a: DocTarget | null, b: DocTarget | null): boolean {
  if (a === null || b === null || typeof a === 'number' || typeof b === 'number') {
    return a === b;
  }
  return a.space === b.space;
}

/** A key per target, for storage keys and caches: `5` for a project, `space-3` for a space. */
export function targetKey(target: DocTarget): string {
  return typeof target === 'number' ? String(target) : `space-${target.space}`;
}

/** The API root of a project or of a documentation space. */
export function targetApi(target: DocTarget): string {
  return typeof target === 'number'
    ? `/api/v1/projects/${target}`
    : `/api/v1/doc-spaces/${target.space}`;
}
