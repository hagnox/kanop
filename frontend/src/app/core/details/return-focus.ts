// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, ElementRef, inject } from '@angular/core';

/**
 * Gives the keyboard focus back to what opened a details panel once the panel is destroyed. Call it
 * while the panel is created, when the trigger still has the focus. The drawer leave animation keeps
 * the panel in the DOM, so the focus may still sit inside it then. A workflow action can move the
 * item out of the list it was opened from, so a trigger that is gone is looked up again by its test
 * id (the item's row in another visible list), then by the `fallbacks` test ids.
 */
export function returnFocusOnClose(fallbacks: () => string[] = () => []): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const trigger = host.ownerDocument.activeElement;
  inject(DestroyRef).onDestroy(() => {
    const doc = host.ownerDocument;
    const active = doc.activeElement;
    const restore = (): void => {
      const now = doc.activeElement;
      if (!now || now === doc.body || host.contains(now)) {
        returnTarget(doc, host, trigger, fallbacks())?.focus();
      }
    };
    // The panel's own confirm dialog (discard edits) still holds the focus in its trap when it
    // closes the panel: the focus goes back once the dialog is gone.
    const dialog = active?.closest('tui-dialog');
    if (dialog) {
      whenRemoved(dialog, restore);
    } else {
      restore();
    }
  });
}

/** Frames to wait for a closing dialog to leave the page, about two seconds. */
const DIALOG_WAIT_FRAMES = 120;

function whenRemoved(element: Element, then: () => void, frames = DIALOG_WAIT_FRAMES): void {
  if (!element.isConnected) {
    then();
  } else if (frames > 0) {
    requestAnimationFrame(() => whenRemoved(element, then, frames - 1));
  }
}

function returnTarget(
  doc: Document,
  host: HTMLElement,
  trigger: Element | null,
  fallbacks: string[],
): HTMLElement | null {
  const outside = (element: Element | null): element is HTMLElement =>
    element instanceof HTMLElement &&
    element !== doc.body &&
    element.isConnected &&
    !host.contains(element);
  if (outside(trigger)) {
    return trigger;
  }
  const triggerId = trigger instanceof HTMLElement ? trigger.dataset['testid'] : '';
  for (const id of [triggerId, ...fallbacks]) {
    const target = id ? doc.querySelector(`[data-testid="${id}"]`) : null;
    if (outside(target)) {
      return target;
    }
  }
  return null;
}
