// SPDX-License-Identifier: AGPL-3.0-only
import { KanopEvent } from '../../model/event';
import { applyToList } from './live-list';

export interface ChangeOptions<T> {
  /** Whether the item still belongs to the list (see {@link applyToList}). */
  readonly belongs?: (item: T) => boolean;
  /** Order the DTOs carry (rank, position): a ranked or moved item lands at its place. */
  readonly order?: (a: T, b: T) => number;
}

/**
 * {@link applyToList} for a screen's list signal: a new array, sorted again when an order is
 * given, only when the event changed the list (else the same array, so signals do not notify).
 */
export function applyChange<T extends { id: number }>(
  list: T[],
  event: KanopEvent,
  { belongs, order }: ChangeOptions<T> = {},
): T[] {
  const next = applyToList(list, event as KanopEvent<T>, belongs);
  if (next === list) {
    return list;
  }
  return order ? [...next].sort(order) : [...next];
}

type Ranked = { id: number; rank: number | null };

/** Stories, as the server lists them: by rank, unranked last, then by id. */
export function byRank(a: Ranked, b: Ranked): number {
  return (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER) || a.id - b.id;
}

/** Releases, and the sprints of a release. */
export function byOrderNumber(a: { orderNumber: number }, b: { orderNumber: number }): number {
  return a.orderNumber - b.orderNumber;
}

/** Board columns. */
export function byPosition(a: { position: number }, b: { position: number }): number {
  return a.position - b.position;
}
