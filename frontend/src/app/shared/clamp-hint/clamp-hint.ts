// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, ElementRef, inject } from '@angular/core';
import { tuiSetSignal } from '@taiga-ui/cdk';
import { TuiHintDirective } from '@taiga-ui/core';

/**
 * Hint with the full text, shown only when the element is cut (width or height), like
 * `tuiHintOverflow` which only measures the width and so misses line-clamped text.
 */
@Directive({
  selector: '[knClampHint]',
  exportAs: 'knClampHint',
  hostDirectives: [{ directive: TuiHintDirective, inputs: ['tuiHintAppearance'] }],
  host: { '(mouseenter)': 'refresh()' },
})
export class ClampHint {
  private readonly hint = inject(TuiHintDirective);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Measures again; a focusable parent described by the hint calls it on focus. */
  refresh(): void {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight, textContent } = this.element;
    const cut = scrollWidth > clientWidth || scrollHeight > clientHeight;
    tuiSetSignal(this.hint.content, cut ? textContent : '');
  }
}
