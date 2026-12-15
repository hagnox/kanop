// SPDX-License-Identifier: AGPL-3.0-only
/** Longest wait for a `scrollend` that may never come (no scroll, or a browser without the event). */
const SETTLE_TIMEOUT_MS = 300;

/**
 * Scrolls `element` to the middle of its scroll containers, keeping `marginEnd` pixels free at the
 * bottom (a sticky footer over the scroller), then calls `then` once the scroll has settled.
 *
 * A Taiga dropdown closes as soon as its host is obscured, so a list opened on a field that is
 * still moving, or that ends up under a sticky footer, never shows.
 */
export function revealThen(element: HTMLElement, marginEnd: number, then: () => void): void {
  const view = element.ownerDocument.defaultView;
  if (!view || typeof element.scrollIntoView !== 'function') {
    then();
    return;
  }
  const before = element.getBoundingClientRect().top;
  element.style.scrollMarginBlockEnd = `${marginEnd}px`;
  element.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (element.getBoundingClientRect().top === before) {
    then();
    return;
  }
  let done = false;
  const settle = () => {
    if (done) {
      return;
    }
    done = true;
    element.ownerDocument.removeEventListener('scrollend', settle, true);
    view.clearTimeout(timer);
    view.requestAnimationFrame(() => then());
  };
  const timer = view.setTimeout(settle, SETTLE_TIMEOUT_MS);
  element.ownerDocument.addEventListener('scrollend', settle, true);
}
