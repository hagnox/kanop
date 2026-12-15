// SPDX-License-Identifier: AGPL-3.0-only
import {
  DOC_RESOLVE_MAX,
  DocPageNode,
  DocReference,
  DocReferenceType,
} from '../../../../model/doc';
import { DocTarget } from '../../../../core/docs/doc-target';
import { ProjectType } from '../../../../model/project';
import { SearchHit } from '../../../../model/search';

/**
 * Words of a page body that may cite an item: `KAN-12` (story), `KAN-T12` (task), `KAN-F3`
 * (feature), `KAN-D4` (page). Project keys follow the backend's rule (letters and digits, one
 * letter at least).
 */
const CANDIDATE = /(?<![A-Za-z0-9-])[A-Z0-9]*[A-Z][A-Z0-9]*-[TFD]?\d+(?![A-Za-z0-9])/g;

/** The distinct candidates of `source` that are not `known` yet, at most one resolve call's worth. */
export function referenceCandidates(source: string, known: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(CANDIDATE)) {
    if (!known.has(match[0])) {
      found.add(match[0]);
      if (found.size === DOC_RESOLVE_MAX) {
        break;
      }
    }
  }
  return [...found];
}

/** One list without duplicates; a later list wins over an earlier one for the same reference. */
export function mergeReferences(...lists: readonly (readonly DocReference[])[]): DocReference[] {
  const merged = new Map<string, DocReference>();
  for (const list of lists) {
    for (const reference of list) {
      merged.set(reference.reference, reference);
    }
  }
  return [...merged.values()];
}

const HIT_TYPES: Record<SearchHit['type'], DocReferenceType> = {
  STORY: 'STORY',
  TASK: 'TASK',
  FEATURE: 'FEATURE',
  DOC_PAGE: 'DOC_PAGE',
};

/** The reference written for a search result. */
export function hitReference(hit: SearchHit): DocReference {
  return {
    reference: hit.reference,
    type: HIT_TYPES[hit.type],
    id: hit.id,
    projectId: hit.projectId,
    spaceId: hit.spaceId ?? null,
    name: hit.name,
    state: hit.state,
    projectType: hit.projectType,
    storyId: hit.storyId,
    storyState: hit.storyState,
    sprintId: hit.sprintId,
  };
}

export function pageReference(
  page: DocPageNode,
  target: DocTarget,
  projectType: ProjectType,
): DocReference {
  return {
    reference: page.reference,
    type: 'DOC_PAGE',
    id: page.id,
    projectId: typeof target === 'number' ? target : null,
    spaceId: typeof target === 'number' ? null : target.space,
    name: page.title,
    state: null,
    projectType,
    storyId: null,
    storyState: null,
    sprintId: null,
  };
}
