// SPDX-License-Identifier: AGPL-3.0-only
import { KanopEvent } from '../../model/event';

/**
 * Applies a project event to a list of items identified by `id`. A deletion (or an event without
 * an item) removes the item; any other change puts the event's DTO in place of the current one,
 * or appends it. `belongs` tells whether the DTO still belongs to this list (a story moved to
 * another sprint leaves the sprint's list). Events arrive in commit order and carry the state
 * after the commit, so the last one applied is the right one. The same array is returned when
 * nothing changes, so signals do not notify for nothing.
 */
export function applyToList<T extends { id: number }>(
  list: readonly T[],
  event: KanopEvent<T>,
  belongs: (item: T) => boolean = () => true,
): readonly T[] {
  if (event.id === null) {
    return list;
  }
  const index = list.findIndex((item) => item.id === event.id);
  const item = event.item;
  if (event.change === 'deleted' || item === null || !belongs(item)) {
    return index < 0 ? list : list.filter((_, i) => i !== index);
  }
  if (index < 0) {
    return [...list, item];
  }
  const next = [...list];
  next[index] = item;
  return next;
}
