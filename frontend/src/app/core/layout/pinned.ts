// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether `element` stays put while the page scrolls (sticky or fixed). The window bar is static on
 * a phone and scrolls away: it must not count as covering the top of the window there.
 */
export function pinned(element: Element): boolean {
  const position = element.ownerDocument.defaultView?.getComputedStyle(element).position;
  return position === 'sticky' || position === 'fixed';
}
