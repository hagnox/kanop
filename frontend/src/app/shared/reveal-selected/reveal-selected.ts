// SPDX-License-Identifier: AGPL-3.0-only
import {
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
} from '@angular/core';

/** The selected story, feature or task note of a page. */
export const SELECTED_NOTE = '.kn-note.selected, .kn-card.selected';

/** How long after a press on the page a selection change counts as the user's own choice. */
const OWN_CHOICE_MS = 1000;

/**
 * Brings the item shown in the details drawer into view. Put on `kn-details-drawer` with the
 * selected item's id (null when nothing is shown).
 *
 * - Selected without a press on the page (a link, Back / Forward, Previous / Next in the drawer):
 *   revealed after render and again once the drawer has given the page its new width (end of its
 *   padding transition).
 * - Picked on the page by the user: it is under their pointer, so a scroll now would move it away.
 *   Only the drawer opening can push it out of view, so it is revealed at the end of that
 *   transition, and not at all when the drawer was already open.
 * - Any later press cancels a reveal still waiting: a late scroll would move what the user is
 *   pointing at.
 */
@Directive({
  selector: '[knRevealSelected]',
  host: {
    '(transitionend)': 'onTransitionEnd($event)',
    '(document:pointerdown)': 'onInput($event)',
    '(document:keydown)': 'onInput($event)',
    '(document:click)': 'onInput($event)',
  },
})
export class RevealSelected {
  readonly knRevealSelected = input<unknown>(null);
  /** Selector of the element to reveal; elements inside the drawer are ignored. */
  readonly knRevealTarget = input(SELECTED_NOTE);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private pending = false;
  private shown = false;
  private pageInputAt = Number.NEGATIVE_INFINITY;

  constructor() {
    effect(() => {
      const opening = !this.shown;
      this.shown = this.knRevealSelected() != null;
      if (!this.shown) {
        this.pending = false;
        return;
      }
      if (performance.now() - this.pageInputAt < OWN_CHOICE_MS) {
        this.pending = opening;
        return;
      }
      this.pending = true;
      afterNextRender(() => this.reveal(), { injector: this.injector });
    });
  }

  protected onInput(event: Event): void {
    // The click that selects a note arrives after the press: it must not cancel what it armed.
    if (event.type !== 'click') {
      this.pending = false;
    }
    const target = event.target as Element | null;
    if (target && this.host.contains(target) && !target.closest('tui-drawer')) {
      this.pageInputAt = performance.now();
    }
  }

  protected onTransitionEnd(event: TransitionEvent): void {
    // Browsers report the logical padding-inline-end transition under its physical name.
    if (event.target === this.host && event.propertyName.startsWith('padding')) {
      this.reveal();
    }
  }

  private reveal(): void {
    if (!this.pending) {
      return;
    }
    const target = Array.from(this.host.querySelectorAll<HTMLElement>(this.knRevealTarget())).find(
      (element) => !element.closest('tui-drawer'),
    );
    // jsdom has no scrollIntoView.
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
