// SPDX-License-Identifier: AGPL-3.0-only
import {
  allowedParents,
  ancestorIds,
  applyMove,
  buildTree,
  descendantIds,
  dropPosition,
  moveForDrop,
} from './doc-tree-model';
import { SAMPLE_PAGES, docNode } from './testing';

describe('doc tree model', () => {
  it('builds the tree in rank order and keeps orphans at the root', () => {
    const pages = [...SAMPLE_PAGES].reverse().concat(docNode({ id: 9, parentId: 99, rank: 3 }));
    const tree = buildTree(pages);
    expect(tree.map((node) => node.page.id)).toEqual([1, 5, 9]);
    expect(tree[0].children.map((node) => node.page.id)).toEqual([2, 3]);
    expect(tree[0].children[1].children.map((node) => node.page.id)).toEqual([4]);
  });

  it('lists descendants, ancestors and the parents a page may move under', () => {
    expect([...descendantIds(SAMPLE_PAGES, 1)].sort()).toEqual([2, 3, 4]);
    expect(ancestorIds(SAMPLE_PAGES, 4)).toEqual([3, 1]);
    expect(allowedParents(SAMPLE_PAGES, 3).map((page) => page.id)).toEqual([1, 2, 5]);
  });

  it('splits a row in before, inside and after', () => {
    expect(dropPosition(101, 100, 140)).toBe('before');
    expect(dropPosition(120, 100, 140)).toBe('inside');
    expect(dropPosition(139, 100, 140)).toBe('after');
  });

  it('turns a drop into a move request', () => {
    expect(moveForDrop(SAMPLE_PAGES, 5, { pageId: 2, position: 'before' }, false)).toEqual({
      parentId: 1,
      rank: 1,
    });
    expect(moveForDrop(SAMPLE_PAGES, 5, { pageId: 2, position: 'after' }, false)).toEqual({
      parentId: 1,
      rank: 2,
    });
    expect(moveForDrop(SAMPLE_PAGES, 5, { pageId: 2, position: 'inside' }, false)).toEqual({
      parentId: 2,
      rank: 1,
    });
    expect(moveForDrop(SAMPLE_PAGES, 2, { pageId: 1, position: 'inside' }, true)).toEqual({
      parentId: 1,
      rank: 2,
    });
  });

  it('drops after an open page as its first sub-page', () => {
    expect(moveForDrop(SAMPLE_PAGES, 5, { pageId: 1, position: 'after' }, true)).toEqual({
      parentId: 1,
      rank: 1,
    });
    expect(moveForDrop(SAMPLE_PAGES, 2, { pageId: 1, position: 'after' }, false)).toEqual({
      parentId: null,
      rank: 2,
    });
  });

  it('refuses a drop on the page itself, under its own sub-pages, or one that changes nothing', () => {
    expect(moveForDrop(SAMPLE_PAGES, 1, { pageId: 1, position: 'inside' }, false)).toBeNull();
    expect(moveForDrop(SAMPLE_PAGES, 1, { pageId: 4, position: 'before' }, false)).toBeNull();
    expect(moveForDrop(SAMPLE_PAGES, 3, { pageId: 2, position: 'after' }, false)).toBeNull();
    expect(moveForDrop(SAMPLE_PAGES, 2, { pageId: 3, position: 'before' }, false)).toBeNull();
  });

  it('applies a move with the ranks renumbered like the server', () => {
    const moved = applyMove(SAMPLE_PAGES, 5, { parentId: 1, rank: 1 });
    const rank = (id: number) => moved.find((page) => page.id === id)!;
    expect(rank(5)).toMatchObject({ parentId: 1, rank: 1 });
    expect(rank(2).rank).toBe(2);
    expect(rank(3).rank).toBe(3);
    expect(rank(1).rank).toBe(1);

    const out = applyMove(SAMPLE_PAGES, 2, { parentId: null, rank: 1 });
    expect(out.find((page) => page.id === 2)).toMatchObject({ parentId: null, rank: 1 });
    expect(out.find((page) => page.id === 1)!.rank).toBe(2);
    expect(out.find((page) => page.id === 5)!.rank).toBe(3);
    expect(out.find((page) => page.id === 3)!.rank).toBe(1);
  });
});
