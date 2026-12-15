// SPDX-License-Identifier: AGPL-3.0-only
import { Directive } from '@angular/core';
import { tuiIsFocusable } from '@taiga-ui/cdk';

/**
 * Keeps Tab and Shift+Tab inside the open Taiga dialog: from its last focusable element Tab goes
 * back to the first one, and the other way round. Taiga's focus trap only pulls the focus back
 * once it has landed outside, so the focus first leaves the page (address bar, then the modal
 * host). Put once on `tui-root`, which every dialog is rendered under.
 */
@Directive({
  selector: '[knDialogFocusCycle]',
  host: { '(keydown)': 'cycle($event)' },
})
export class DialogFocusCycle {
  protected cycle(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || event.defaultPrevented || !(event.target instanceof Element)) {
      return;
    }
    const dialog = dialogOf(event.target);
    if (!dialog) {
      return;
    }
    const focusables = tabbables(dialog);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!first || !last) {
      return;
    }
    const outside = !dialog.contains(event.target);
    if (event.shiftKey && (outside || event.target === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (outside || event.target === last)) {
      event.preventDefault();
      first.focus();
    }
  }
}

/** The topmost dialog holding `target`, or under the modal host Taiga focuses on opening. */
function dialogOf(target: Element): HTMLElement | null {
  return (
    target.closest<HTMLElement>('tui-dialog') ??
    (target.matches('tui-modal') ? target.querySelector<HTMLElement>('tui-dialog') : null)
  );
}

function tabbables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('*')).filter(
    (element) =>
      tuiIsFocusable(element) &&
      element.tabIndex >= 0 &&
      !element.closest('[inert]') &&
      element.checkVisibility({ visibilityProperty: true }),
  );
}
