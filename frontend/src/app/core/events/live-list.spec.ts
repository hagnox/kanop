// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { KanopEvent } from '../../model/event';
import { applyToList } from './live-list';

interface Item {
  id: number;
  name: string;
  sprintId: number | null;
}

const event = (change: string, id: number | null, item: Item | null): KanopEvent<Item> => ({
  type: `story.${change}`,
  projectId: 1,
  entity: 'story',
  id,
  change,
  actorId: 2,
  originClientId: null,
  item,
});

const list: readonly Item[] = [
  { id: 1, name: 'One', sprintId: 5 },
  { id: 2, name: 'Two', sprintId: 5 },
];

describe('applyToList', () => {
  it('appends a created item and replaces an updated one in place', () => {
    const created = applyToList(list, event('created', 3, { id: 3, name: 'Three', sprintId: 5 }));
    expect(created.map((i) => i.id)).toEqual([1, 2, 3]);
    const updated = applyToList(list, event('updated', 1, { id: 1, name: 'Renamed', sprintId: 5 }));
    expect(updated.map((i) => i.name)).toEqual(['Renamed', 'Two']);
  });

  it('removes a deleted item or one without a DTO', () => {
    expect(applyToList(list, event('deleted', 2, null)).map((i) => i.id)).toEqual([1]);
    expect(applyToList(list, event('updated', 1, null)).map((i) => i.id)).toEqual([2]);
  });

  it('removes an item that no longer belongs to the list and ignores one that never did', () => {
    const inSprint = (item: Item) => item.sprintId === 5;
    const moved = applyToList(
      list,
      event('moved', 1, { id: 1, name: 'One', sprintId: 6 }),
      inSprint,
    );
    expect(moved.map((i) => i.id)).toEqual([2]);
    const foreign = event('created', 9, { id: 9, name: 'Other sprint', sprintId: 6 });
    expect(applyToList(list, foreign, inSprint)).toBe(list);
  });

  it('returns the same array when nothing changes', () => {
    expect(applyToList(list, event('deleted', 42, null))).toBe(list);
    expect(applyToList(list, event('updated', null, null))).toBe(list);
  });
});
