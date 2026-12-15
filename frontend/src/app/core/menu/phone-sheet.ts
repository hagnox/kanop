// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, TemplateRef, inject } from '@angular/core';
import { TuiDialogService } from '@taiga-ui/core';
import { Subscription } from 'rxjs';

/** Longer than Taiga's dialog leave animation (300 ms at normal speed). */
const LEAVE_MS = 600;

/**
 * A row menu shown in a dialog on a phone, where a dropdown does not fit beside its card. Create it
 * in an injection context (a field initializer).
 */
export class PhoneSheet {
  private readonly dialogs = inject(TuiDialogService);
  private sheet: Subscription | null = null;
  /** Drops the action still waiting for the focus (its listener and its timer). */
  private cancel: () => void = () => undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.sheet?.unsubscribe();
      this.cancel();
    });
  }

  /** `closed` runs when the user closes the dialog (Escape, close button, outside tap). */
  show(content: TemplateRef<unknown>, label: string, closed: () => void): void {
    this.sheet = this.dialogs.open(content, { size: 's', label }).subscribe({
      complete: () => {
        this.sheet = null;
        closed();
      },
    });
  }

  /**
   * Closes the menu on its chosen entry, which goes away with it, then runs `action` with the focus
   * on the menu button: a dialog the action opens gives the focus back there when it closes. The
   * sheet dialog keeps the focus until it has left, and a dialog opened before that would give it
   * back to the removed entry, so the action waits for the button's focus, or for the leave
   * animation when the tap gave the button no focus. Without a sheet it runs at once.
   */
  close(button: HTMLElement | null, action: () => void = () => undefined): void {
    const run = () => {
      button?.focus();
      action();
    };
    const sheet = this.sheet;
    this.sheet = null;
    if (sheet === null || button === null) {
      sheet?.unsubscribe();
      run();
      return;
    }
    sheet.unsubscribe();
    this.cancel();
    const cancel = () => {
      button.removeEventListener('focus', onFocus);
      clearTimeout(left);
      this.cancel = () => undefined;
    };
    const onFocus = () => {
      cancel();
      run();
    };
    button.addEventListener('focus', onFocus);
    const left = setTimeout(onFocus, LEAVE_MS);
    this.cancel = cancel;
  }
}
