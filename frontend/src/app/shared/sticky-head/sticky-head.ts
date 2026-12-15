// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * Column headers of a board that scrolls sideways. `position: sticky` stops at the nearest scroll
 * container, and a board with `overflow-x: auto` is one in both directions, so headers inside it
 * scrolled away with the page. The headers live above the board instead, stuck under the window
 * bar (`.kn-sticky-head`, styles.scss), and follow the board's horizontal scroll. A sideways wheel
 * (or trackpad) scroll over them scrolls the board.
 *
 * Give the headers the same width and columns as the board's content so they line up.
 */
@Directive({
  selector: '[knStickyHead]',
  host: { class: 'kn-sticky-head' },
})
export class StickyHead {
  /** The element that scrolls sideways under the headers. */
  readonly knStickyHead = input.required<HTMLElement>();

  constructor() {
    const head: HTMLElement = inject(ElementRef).nativeElement;
    effect((onCleanup) => {
      const board = this.knStickyHead();
      const follow = () => {
        head.scrollLeft = board.scrollLeft;
      };
      const forward = (event: WheelEvent) => {
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (delta !== 0) {
          board.scrollLeft += delta;
        }
      };
      follow();
      board.addEventListener('scroll', follow, { passive: true });
      head.addEventListener('wheel', forward, { passive: true });
      onCleanup(() => {
        board.removeEventListener('scroll', follow);
        head.removeEventListener('wheel', forward);
      });
    });
  }
}
