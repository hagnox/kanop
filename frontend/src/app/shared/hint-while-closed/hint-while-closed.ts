// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, effect, inject } from '@angular/core';
import { TuiDropdownOpen, TuiHintDirective, TuiHintHover } from '@taiga-ui/core';

/**
 * On an element with `tuiHint` / `tuiHintOverflow` inside a dropdown trigger (`tuiDropdownOpen`,
 * or a `tui-textfield` select): the hint closes when the list opens and stays off while it is
 * open, so it never covers the list (the pointer is still over the trigger after the click).
 */
@Directive({
  selector: '[knHintWhileClosed]',
})
export class HintWhileClosed {
  private readonly hint = inject(TuiHintDirective, { self: true });
  private readonly hover = inject(TuiHintHover, { self: true });
  private readonly dropdown = inject(TuiDropdownOpen);

  constructor() {
    effect(() => {
      const open = this.dropdown.open();
      // Hiding through the hover driver would be delayed by tuiHintHideDelay and then dropped
      // by the disabled driver: close the hint directly.
      if (open) {
        this.hint.toggle(false);
      }
      this.hover.enabled = !open;
    });
  }
}
