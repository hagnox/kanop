// SPDX-License-Identifier: AGPL-3.0-only
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const target = Math.max(0, Math.min(items.length - 1, to));
  if (from < 0 || from >= items.length || from === target) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function rankOfIndex(index: number): number {
  return index + 1;
}

export function neighbourIndex(index: number, direction: -1 | 1, length: number): number | null {
  const target = index + direction;
  return target < 0 || target >= length ? null : target;
}
