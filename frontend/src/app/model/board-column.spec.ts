// SPDX-License-Identifier: AGPL-3.0-only
import { BoardColumn, columnFor } from './board-column';

describe('columnFor', () => {
  const column = (id: number, category: BoardColumn['category']): BoardColumn => ({
    id,
    board: 'SCRUM',
    name: `c${id}`,
    category,
    position: id,
    wipLimit: null,
  });
  const columns = [column(1, 'TODO'), column(2, 'IN_PROGRESS'), column(3, 'IN_PROGRESS')];

  it('keeps the item column while it matches the category', () => {
    expect(columnFor(columns, 3, 'IN_PROGRESS')?.id).toBe(3);
  });

  it('falls back to the first column of the category', () => {
    expect(columnFor(columns, null, 'IN_PROGRESS')?.id).toBe(2);
    expect(columnFor(columns, 1, 'IN_PROGRESS')?.id).toBe(2);
    expect(columnFor(columns, null, 'DONE')).toBeNull();
  });
});
