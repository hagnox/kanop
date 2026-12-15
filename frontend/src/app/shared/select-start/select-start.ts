// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Keeps the start of a select's value in view when the field gets the focus. Chrome drops the
 * ellipsis of a focused input and the caret lands at the end of the value, so a long name showed
 * only its tail.
 */
@Directive({
  selector: 'input[knSelectStart]',
  host: { '(focus)': 'showStart()' },
})
export class SelectStart {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

  protected showStart(): void {
    // After the focus handlers of the field, which place the caret.
    requestAnimationFrame(() => {
      if (document.activeElement === this.input) {
        this.input.setSelectionRange(0, 0);
        this.input.scrollLeft = 0;
      }
    });
  }
}
