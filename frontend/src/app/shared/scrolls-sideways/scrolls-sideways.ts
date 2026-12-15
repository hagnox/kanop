// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, Directive, ElementRef, afterNextRender, inject, signal } from '@angular/core';

/**
 * Sets `kn-scrolls-sideways` on a horizontal scroller while its content is wider than it, so what
 * is laid across the content (a board's lane headers) can keep its parts in the visible width. The
 * window width cannot tell: the details panel narrows the scroller as much as a tablet does.
 */
@Directive({
  selector: '[knScrollsSideways]',
  host: { '[class.kn-scrolls-sideways]': 'sideways()' },
})
export class ScrollsSideways {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly sideways = signal(false);

  constructor() {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => this.measure());
    afterNextRender(() => {
      observer.observe(this.element);
      // The content's width changes with the number of columns, the scroller's does not.
      for (const child of Array.from(this.element.children)) {
        observer.observe(child);
      }
      this.measure();
    });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private measure(): void {
    const { scrollWidth, clientWidth } = this.element;
    this.sideways.set(clientWidth > 0 && scrollWidth - clientWidth > 1);
  }
}
