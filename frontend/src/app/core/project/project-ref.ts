// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A project in a page URL is its key (`/projects/KAN/board`). A number is the project id of a
 * link written before references (bookmarks, notifications); it still opens the project. A key
 * always holds a letter, so the two never mix up.
 */
export type ProjectRef = number | string;

/** The project of a URL segment, or null when it can name none (it also goes into API paths). */
export function projectRefOf(segment: string | null | undefined): ProjectRef | null {
  if (!segment || !/^[A-Za-z0-9]{1,18}$/.test(segment)) {
    return null;
  }
  return /^\d+$/.test(segment) ? (Number(segment) > 0 ? Number(segment) : null) : segment;
}

export function isProjectRef(project: { id: number; pkey: string }, ref: ProjectRef): boolean {
  return typeof ref === 'number'
    ? project.id === ref
    : project.pkey.toUpperCase() === ref.toUpperCase();
}

/** Project key of an item reference: `KAN-12`, `KAN-T7`, `KAN-D4` -> `KAN` (a key holds no dash). */
export function projectKeyOf(ref: string): string {
  return ref.slice(0, ref.lastIndexOf('-'));
}

/** Page URL of a story, from its reference: `KAN-12` -> `/projects/KAN/stories/12`. */
export function storyPagePath(ref: string): string {
  return `/projects/${projectKeyOf(ref)}/stories/${ref.slice(ref.lastIndexOf('-') + 1)}`;
}

/** Whether a sprint or release is the one a URL names, by reference (`S7`) or by id (older links). */
export function hasRef(item: { id: number; ref: string }, ref: string | null): boolean {
  if (!ref) {
    return false;
  }
  return /^\d+$/.test(ref) ? item.id === Number(ref) : item.ref.toUpperCase() === ref.toUpperCase();
}
