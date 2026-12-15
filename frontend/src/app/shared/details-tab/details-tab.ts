// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';

/**
 * ARIA tab semantics for a Taiga `tuiTab` button, which has none: `role="tab"`, `aria-selected`
 * and `aria-controls` (the panel id), and `role="tablist"` on the `tui-tabs` holding it.
 * `tui-tabs-with-more` stamps the same tab template again in its "More" dropdown, outside any tab
 * list: that copy stays a plain button, so it is never an orphan tab.
 *
 * In that dropdown the arrow keys move between the entries: Taiga's own handler looks for the
 * closest focusable element starting from the focused entry itself, so it never moves. Once an
 * entry is chosen, the focus goes to its tab, now shown in the bar, instead of staying on "More".
 */
@Directive({
  selector: '[knDetailsTab]',
  host: {
    '[attr.role]': "inTabList() ? 'tab' : null",
    '[attr.aria-selected]': 'inTabList() ? selected() : null',
    '[attr.aria-controls]': 'inTabList() ? knDetailsTab() : null',
    '(keydown)': 'moveInMenu($event)',
    '(click)': 'focusInBar()',
  },
})
export class DetailsTab {
  /** Id of the panel this tab shows. */
  readonly knDetailsTab = input.required<string>();
  readonly selected = input(false);

  protected readonly inTabList = signal(false);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => {
      const list = this.el.parentElement?.closest('tui-tabs');
      if (list) {
        list.setAttribute('role', 'tablist');
        this.inTabList.set(true);
      }
    });
  }

  protected moveInMenu(event: KeyboardEvent): void {
    const menu = this.inTabList() ? null : this.el.closest('tui-dropdown');
    const step = MENU_KEYS[event.key];
    if (!menu || step === undefined) {
      return;
    }
    const entries = Array.from(menu.querySelectorAll<HTMLElement>('[tuiTab]'));
    const index = entries.indexOf(this.el);
    const target =
      step === 'first' ? entries[0] : step === 'last' ? entries.at(-1) : entries[index + step];
    event.preventDefault();
    // Taiga's handler on the dropdown would focus this entry again.
    event.stopPropagation();
    target?.focus();
  }

  protected focusInBar(): void {
    if (this.inTabList()) {
      return;
    }
    const doc = this.el.ownerDocument;
    const panel = this.knDetailsTab();
    // After Taiga's own handler, which focuses "More", and after the bar shows the chosen tab.
    doc.defaultView?.requestAnimationFrame(() =>
      doc.querySelector<HTMLElement>(`[role="tab"][aria-controls="${panel}"]`)?.focus(),
    );
  }
}

const MENU_KEYS: Record<string, -1 | 1 | 'first' | 'last'> = {
  ArrowDown: 1,
  ArrowUp: -1,
  Home: 'first',
  End: 'last',
};
