// SPDX-License-Identifier: AGPL-3.0-only
import { DocReference } from '../../../../model/doc';
import { SearchHit } from '../../../../model/search';
import { docNode } from '../testing';
import {
  hitReference,
  mergeReferences,
  pageReference,
  referenceCandidates,
} from './doc-references';
import { docReference } from '../../../../core/docs/testing';

const ref = (reference: string, name = reference): DocReference =>
  docReference({ reference, id: 1, name, state: null });

function hit(patch: Partial<SearchHit>): SearchHit {
  return {
    type: 'STORY',
    id: 7,
    uid: 12,
    reference: 'KAN-12',
    name: 'Login',
    state: 'TODO',
    projectId: 5,
    projectKey: 'KAN',
    projectName: 'Kanop',
    projectType: 'SCRUM',
    storyId: null,
    storyState: null,
    sprintId: null,
    ...patch,
  } as SearchHit;
}

describe('referenceCandidates', () => {
  it('finds stories, tasks, features and pages of any project key, once each', () => {
    expect(
      referenceCandidates('KAN-12, KAN-T3 and KAN-F4; OPS2-D9 then KAN-12 again', new Set()),
    ).toEqual(['KAN-12', 'KAN-T3', 'KAN-F4', 'OPS2-D9']);
  });

  it('skips known references and words that only look alike', () => {
    expect(referenceCandidates('KAN-12 kan-13 XKAN-T3x a-KAN-4 2-3', new Set(['KAN-12']))).toEqual(
      [],
    );
  });

  it('stops at the most references one resolve call takes', () => {
    const source = Array.from({ length: 250 }, (_, i) => `KAN-${i + 1}`).join(' ');
    expect(referenceCandidates(source, new Set())).toHaveLength(200);
  });
});

describe('mergeReferences', () => {
  it('keeps one entry per reference, the later list winning', () => {
    expect(mergeReferences([ref('KAN-1', 'old'), ref('KAN-2')], [ref('KAN-1', 'new')])).toEqual([
      ref('KAN-1', 'new'),
      ref('KAN-2'),
    ]);
  });
});

describe('references of picked items', () => {
  it('uses the reference of the search result, a feature included', () => {
    expect(hitReference(hit({})).reference).toBe('KAN-12');
    expect(hitReference(hit({ type: 'FEATURE', reference: 'KAN-F3', uid: 3 }))).toEqual(
      docReference({ reference: 'KAN-F3', type: 'FEATURE', spaceId: null }),
    );
  });

  it('turns a tree page into a page reference', () => {
    expect(pageReference(docNode({ id: 4, title: 'Install' }), 5, 'KANBAN')).toEqual(
      docReference({
        reference: 'KAN-D4',
        type: 'DOC_PAGE',
        id: 4,
        name: 'Install',
        state: null,
        projectType: 'KANBAN',
        spaceId: null,
      }),
    );
  });
});
