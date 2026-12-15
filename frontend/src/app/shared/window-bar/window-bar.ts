// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, DestroyRef, Directive, ElementRef, Service, inject } from '@angular/core';

import { pinned } from '../../core/layout/pinned';

export const WINDOW_BAR_HEIGHT = '--kn-window-bar-height';

/**
 * Publishes the height of the window bars on the page as `--kn-window-bar-height` on the root, so
 * the panels that stick inside a window and the page scroll padding start below the stuck bar even
 * when it wraps onto several rows. Two pages can be on screen for a moment during a navigation:
 * the tallest bar wins, and the variable is removed with the last bar.
 */
@Service()
export class WindowBarHeight {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly heights = new Map<Element, number>();

  track(bar: Element): () => void {
    const measure = () => {
      this.heights.set(bar, pinned(bar) ? bar.getBoundingClientRect().height : 0);
      this.publish();
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(bar);
    return () => {
      observer?.disconnect();
      this.heights.delete(bar);
      this.publish();
    };
  }

  private publish(): void {
    if (this.heights.size === 0) {
      this.root.style.removeProperty(WINDOW_BAR_HEIGHT);
      return;
    }
    this.root.style.setProperty(WINDOW_BAR_HEIGHT, `${Math.max(...this.heights.values())}px`);
  }
}

/** Every `.kn-window-bar` reports its height (`WindowBarHeight`). */
@Directive({
  selector: '.kn-window-bar',
})
export class WindowBar {
  constructor() {
    const untrack = inject(WindowBarHeight).track(inject(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(untrack);
  }
}
