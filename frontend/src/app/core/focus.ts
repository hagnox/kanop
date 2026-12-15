// SPDX-License-Identifier: AGPL-3.0-only
import { Injector, afterNextRender } from '@angular/core';

const RETRY_DELAY_MS = 50;
const MAX_RETRIES = 60;

/**
 * Focuses the first of `testIds` found under `root` once the render settled. While a Taiga
 * modal (confirm, discard) is closing the whole app is `inert` until its leave animation ends, and
 * `focus()` on an inert element does nothing, so the focus would stay on the body: the attempt
 * is repeated until the target accepts the focus (about 3 s at most).
 */
export function restoreFocus(injector: Injector, root: HTMLElement, testIds: string[]): void {
  afterNextRender(
    () => {
      setTimeout(() => attempt(root, testIds, MAX_RETRIES));
    },
    { injector },
  );
}

function attempt(root: HTMLElement, testIds: string[], retries: number): void {
  const doc = root.ownerDocument;
  if (doc.activeElement?.matches('input, textarea, select, [contenteditable]')) {
    return;
  }
  for (const id of testIds) {
    const target = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!target) {
      continue;
    }
    if (!target.closest('[inert]')) {
      target.focus();
      return;
    }
    if (retries > 0) {
      setTimeout(() => attempt(root, testIds, retries - 1), RETRY_DELAY_MS);
    }
    return;
  }
}

/**
 * After a refused submit, focuses the first field of `root` the form marks invalid (Angular's
 * `ng-invalid` class on the control element), or `fallback` when the server refused a value no
 * validator knows about (a taken name).
 */
export function focusFirstInvalid(injector: Injector, root: HTMLElement, fallback?: string): void {
  afterNextRender(
    () => {
      const field =
        root.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid') ??
        (fallback ? root.querySelector<HTMLElement>(`[data-testid="${fallback}"]`) : null);
      field?.focus();
    },
    { injector },
  );
}
