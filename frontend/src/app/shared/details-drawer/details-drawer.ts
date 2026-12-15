// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TuiDrawer } from '@taiga-ui/kit';

/** Content width below which the page is not narrowed next to the drawer. */
const MIN_CONTENT_REM = 40;
/** Gap kept between the content and the drawer (window bars bleed 1rem into it). */
const GUTTER_REM = 2;

/** What the drawer needs from the details panel shown in it. */
export interface DetailsDrawerPanel {
  requestClose(): void;
}

/**
 * Page content with the details of the selected item in a non-modal drawer sliding in from the
 * right: the page stays usable (selection, drag and drop) while the drawer is open. Rendered in
 * place rather than in a Taiga portal, so the details stay in the page's DOM and tab order.
 */
@Component({
  imports: [TuiDrawer],
  selector: 'kn-details-drawer',
  styleUrl: './details-drawer.scss',
  templateUrl: './details-drawer.html',
  host: {
    '[class.open]': 'open()',
    '[class.focus]': 'open() && focus()',
    '[style.--kn-details-drawer-reserve]': "reserve() + 'px'",
    '(window:resize)': 'measure()',
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class DetailsDrawer {
  readonly open = input(false);
  /** Focus mode: the drawer takes the whole width Taiga allows. */
  readonly focus = input(false);

  /**
   * Part of the drawer that overlaps the page content: pages are centred, so the space between
   * their right edge and the window already takes part of the drawer.
   */
  protected readonly reserve = signal(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  // Nested panels (a task opened inside a story) register after their parent: the last one is shown.
  private readonly panels: DetailsDrawerPanel[] = [];

  constructor() {
    afterRenderEffect(() => {
      if (this.open()) {
        this.measure();
      }
    });
    const body = this.host.ownerDocument.body;
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(body);
      // The page narrows when the assistant panel opens beside it.
      observer.observe(this.host);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  register(panel: DetailsDrawerPanel): () => void {
    this.panels.push(panel);
    return () => {
      const index = this.panels.indexOf(panel);
      if (index >= 0) {
        this.panels.splice(index, 1);
      }
    };
  }

  protected measure(): void {
    const view = this.host.ownerDocument.defaultView;
    const drawer = this.host.querySelector<HTMLElement>(':scope > tui-drawer');
    if (!view || !drawer) {
      return;
    }
    const rem = parseFloat(view.getComputedStyle(this.host.ownerDocument.documentElement).fontSize);
    // Too little room left beside the drawer (planning sprints, kanban columns collapse): it
    // covers the page like any drawer instead.
    // The drawer opens at the left of the assistant panel when that one is open.
    const end = view.innerWidth - assistantWidth(this.host.ownerDocument);
    if (end - drawer.offsetWidth < MIN_CONTENT_REM * rem) {
      this.reserve.set(0);
      return;
    }
    const free = end - this.host.getBoundingClientRect().right;
    const overlap = drawer.offsetWidth + GUTTER_REM * rem - free;
    this.reserve.set(Math.max(0, Math.round(overlap)));
  }

  /**
   * The drawer is not modal, so focus often stays on the page (the card just clicked): Escape
   * there still closes it. Escape inside the drawer is handled by the details themselves, and
   * keys owned by a field, an open dropdown or a dialog are left alone.
   */
  protected onEscape(event: Event): void {
    const panel = this.panels.at(-1);
    const target = event.target as HTMLElement | null;
    if (!this.open() || !panel || event.defaultPrevented) {
      return;
    }
    if (
      target?.closest(
        'tui-drawer, input, textarea, select, [contenteditable], [aria-expanded="true"], tui-dialog, tui-dropdown',
      ) ||
      this.host.ownerDocument.querySelector('tui-dialog')
    ) {
      return;
    }
    panel.requestClose();
  }
}

function assistantWidth(document: Document): number {
  return document.querySelector<HTMLElement>('[data-kn-assistant-column]')?.offsetWidth ?? 0;
}
