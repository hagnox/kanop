// SPDX-License-Identifier: AGPL-3.0-only
import { TaskState } from './task';

export type BoardType = 'SCRUM' | 'KANBAN';
/** Workflow meaning of a column; it is also the task state on the Scrum board. */
export type ColumnCategory = TaskState;
export const COLUMN_CATEGORIES: ColumnCategory[] = ['TODO', 'IN_PROGRESS', 'DONE'];

export interface BoardColumn {
  id: number;
  board: BoardType;
  name: string;
  category: ColumnCategory;
  position: number;
  wipLimit: number | null;
}

export interface BoardColumnRequest {
  name: string;
  category: ColumnCategory;
  wipLimit: number | null;
}

/**
 * The column an item sits in: its own column when it still matches its category, else the first
 * column of that category (items moved by other means keep a stale or empty column).
 */
export function columnFor(
  columns: readonly BoardColumn[],
  columnId: number | null,
  category: ColumnCategory,
): BoardColumn | null {
  return (
    columns.find((column) => column.id === columnId && column.category === category) ??
    columns.find((column) => column.category === category) ??
    null
  );
}

/**
 * Stable key of a column in test ids and DOM: the category for the first column of a category
 * (the default columns), the column id for the added ones.
 */
export function columnKey(columns: readonly BoardColumn[], column: BoardColumn): string {
  const first = columns.find((other) => other.category === column.category);
  return first?.id === column.id ? column.category : String(column.id);
}
