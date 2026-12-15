// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The item before (-1) or after (1) the selected one, searched in the list that contains it, as
 * legacy previous / next in the details panel. Null when the item is first, last or not listed.
 */
export function neighbourOf<T extends { id: number }>(
  lists: readonly (readonly T[])[],
  selectedId: number | null,
  step: -1 | 1,
): T | null {
  for (const list of lists) {
    const index = list.findIndex((item) => item.id === selectedId);
    if (index >= 0) {
      return list[index + step] ?? null;
    }
  }
  return null;
}
