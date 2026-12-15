// SPDX-License-Identifier: AGPL-3.0-only
import { projectKeyOf } from '../project/project-ref';

/** Router commands of a documentation space: `['/spaces', 'HB']`. */
export function spaceHome(spaceKey: string): string[] {
  return ['/spaces', spaceKey];
}

/** The space of a page reference: `HB-D4` -> `['/spaces', 'HB']` (spaces share the key rule). */
export function spacePath(reference: string): string[] {
  return spaceHome(projectKeyOf(reference));
}
