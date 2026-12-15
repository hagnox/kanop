// SPDX-License-Identifier: AGPL-3.0-only
import { DocPage, DocPageMoveRequest, DocPageNode } from '../../../model/doc';

export interface DocTreeNode {
  readonly page: DocPageNode;
  readonly children: readonly DocTreeNode[];
}

/** Where a dragged page lands relative to the row under the pointer. */
export type DropPosition = 'before' | 'inside' | 'after';

export interface DropTarget {
  readonly pageId: number;
  readonly position: DropPosition;
}

function byRank(a: DocPageNode, b: DocPageNode): number {
  return a.rank - b.rank || a.id - b.id;
}

/** Children of `parentId` (null: the roots), in rank order. */
export function siblingsOf(pages: readonly DocPageNode[], parentId: number | null): DocPageNode[] {
  return pages.filter((page) => page.parentId === parentId).sort(byRank);
}

/**
 * The tree of the flat list the server sends. A page whose parent is missing (deleted while its
 * event was on the way) is shown at the root rather than lost.
 */
export function buildTree(pages: readonly DocPageNode[]): DocTreeNode[] {
  const ids = new Set(pages.map((page) => page.id));
  const build = (parentId: number | null): DocTreeNode[] =>
    pages
      .filter((page) =>
        parentId === null
          ? page.parentId === null || !ids.has(page.parentId)
          : page.parentId === parentId,
      )
      .sort(byRank)
      .map((page) => ({ page, children: build(page.id) }));
  return build(null);
}

/** Ids of the page's sub-pages at every depth, the page excluded. */
export function descendantIds(pages: readonly DocPageNode[], pageId: number): Set<number> {
  const result = new Set<number>();
  const queue = [pageId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const page of pages) {
      if (page.parentId === id && !result.has(page.id)) {
        result.add(page.id);
        queue.push(page.id);
      }
    }
  }
  return result;
}

/** Ids of the page's ancestors, nearest first. */
export function ancestorIds(pages: readonly DocPageNode[], pageId: number): number[] {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const result: number[] = [];
  let parentId = byId.get(pageId)?.parentId ?? null;
  while (parentId !== null && !result.includes(parentId)) {
    result.push(parentId);
    parentId = byId.get(parentId)?.parentId ?? null;
  }
  return result;
}

/** The pages under which `pageId` may be moved: not itself, not one of its sub-pages. */
export function allowedParents(pages: readonly DocPageNode[], pageId: number): DocPageNode[] {
  const excluded = descendantIds(pages, pageId).add(pageId);
  return pages.filter((page) => !excluded.has(page.id));
}

/**
 * The move a drop asks for, or null when it changes nothing or would put the page under itself.
 * `expanded` tells whether the target shows its sub-pages: the line drawn below an open page is
 * above its first sub-page, so dropping "after" it lands there.
 */
export function moveForDrop(
  pages: readonly DocPageNode[],
  draggedId: number,
  target: DropTarget,
  expanded: boolean,
): DocPageMoveRequest | null {
  const dragged = pages.find((page) => page.id === draggedId);
  const over = pages.find((page) => page.id === target.pageId);
  if (!dragged || !over || over.id === draggedId || descendantIds(pages, draggedId).has(over.id)) {
    return null;
  }
  const hasChildren = pages.some((page) => page.parentId === over.id && page.id !== draggedId);
  let request: DocPageMoveRequest;
  if (target.position === 'inside') {
    request = { parentId: over.id, rank: childCount(pages, over.id, draggedId) + 1 };
  } else if (target.position === 'after' && expanded && hasChildren) {
    request = { parentId: over.id, rank: 1 };
  } else {
    const siblings = siblingsOf(pages, over.parentId).filter((page) => page.id !== draggedId);
    const index = siblings.findIndex((page) => page.id === over.id);
    request = { parentId: over.parentId, rank: index + (target.position === 'before' ? 1 : 2) };
  }
  return isSamePlace(pages, dragged, request) ? null : request;
}

function childCount(pages: readonly DocPageNode[], parentId: number, except: number): number {
  return pages.filter((page) => page.parentId === parentId && page.id !== except).length;
}

/** Whether the request leaves the page where it is (same parent, same position). */
export function isSamePlace(
  pages: readonly DocPageNode[],
  page: DocPageNode,
  request: DocPageMoveRequest,
): boolean {
  if (page.parentId !== request.parentId) {
    return false;
  }
  const current = siblingsOf(pages, page.parentId).findIndex((sibling) => sibling.id === page.id);
  return current + 1 === request.rank;
}

/**
 * The list after the move, ranks renumbered from 1 like the server does, so the tree shows the
 * result at once; the server's `docPage.moved` events then confirm it.
 */
export function applyMove(
  pages: readonly DocPageNode[],
  pageId: number,
  request: DocPageMoveRequest,
): DocPageNode[] {
  const page = pages.find((candidate) => candidate.id === pageId);
  if (!page) {
    return [...pages];
  }
  const ranks = new Map<number, number>();
  const renumber = (list: readonly DocPageNode[]) =>
    list.forEach((item, index) => ranks.set(item.id, index + 1));
  const without = (parentId: number | null) =>
    siblingsOf(pages, parentId).filter((sibling) => sibling.id !== pageId);
  if (page.parentId !== request.parentId) {
    renumber(without(page.parentId));
  }
  const target = without(request.parentId);
  const index = Math.max(0, Math.min(request.rank - 1, target.length));
  renumber([...target.slice(0, index), page, ...target.slice(index)]);
  return pages.map((item) => {
    const rank = ranks.get(item.id) ?? item.rank;
    const parentId = item.id === pageId ? request.parentId : item.parentId;
    return rank === item.rank && parentId === item.parentId ? item : { ...item, rank, parentId };
  });
}

/** The tree row of a page the server just answered with. */
export function nodeOf(page: DocPage): DocPageNode {
  return {
    id: page.id,
    uid: page.uid,
    reference: page.reference,
    parentId: page.parentId,
    rank: page.rank,
    title: page.title,
    updatedAt: page.updatedAt,
    updatedBy: page.updatedBy,
  };
}

/**
 * The drop position for a pointer at `y` over a row spanning `top` to `bottom`: the upper and
 * lower quarters put the page beside the row, the middle puts it inside.
 */
export function dropPosition(y: number, top: number, bottom: number): DropPosition {
  const quarter = (bottom - top) / 4;
  if (y < top + quarter) {
    return 'before';
  }
  return y > bottom - quarter ? 'after' : 'inside';
}
