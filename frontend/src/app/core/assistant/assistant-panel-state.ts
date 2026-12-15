// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, Service, computed, effect, inject, signal } from '@angular/core';
import { TUI_BREAKPOINT } from '@taiga-ui/core';

/** Key that opens or closes the assistant panel, outside text fields (`[` folds the sidebar). */
export const ASSISTANT_SHORTCUT = ']';

/** Window width under which the docked panel leaves a page too little room for side columns. */
const CROWDED_QUERY = '(max-width: 99.99rem)';

/**
 * Open state of the assistant panel. From 1280 px it is the outermost column on the right and
 * takes its width from the page (`--kn-assistant-width` on the root, read by the details drawer,
 * the alerts and the docs layout). Narrower, the page would keep too little room beside it: the
 * panel is a dialog over the page, the whole screen below 768 px.
 */
@Service()
export class AssistantPanelState {
  private readonly breakpoint = inject(TUI_BREAKPOINT);

  readonly open = signal(false);
  readonly overlay = computed(() => this.breakpoint() !== 'desktopLarge');
  readonly fullScreen = computed(() => this.breakpoint() === 'mobile');
  readonly docked = computed(() => this.open() && !this.overlay());
  private readonly narrowWindow = signal(false);
  /**
   * The panel is docked in a window under about 1600 px: pages with columns of their own (the
   * docs tree and outline) fold them into drawers or buttons to keep the text readable.
   */
  readonly crowded = computed(() => this.docked() && this.narrowWindow());

  constructor() {
    const document = inject(DOCUMENT);
    const query = document.defaultView?.matchMedia?.(CROWDED_QUERY);
    if (query) {
      this.narrowWindow.set(query.matches);
      query.addEventListener('change', (event) => this.narrowWindow.set(event.matches));
    }
    const root = document.documentElement;
    effect(() => {
      if (this.docked()) {
        root.style.setProperty('--kn-assistant-width', 'var(--kn-assistant-panel-width)');
      } else {
        root.style.removeProperty('--kn-assistant-width');
      }
    });
  }

  toggle(): void {
    this.open.update((open) => !open);
  }
}
