// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, afterNextRender } from '@angular/core';
import { tuiGenerateId, tuiInjectElement } from '@taiga-ui/cdk';

/**
 * On the element that names a Taiga dropdown: points the dropdown (the element carrying the
 * `tuiDropdownRole` role) at it with `aria-labelledby`. Taiga sets that role but has no input for
 * the accessible name.
 */
@Directive({
  selector: '[knPopupLabel]',
  exportAs: 'knPopupLabel',
  host: { '[id]': 'id' },
})
export class PopupLabel {
  readonly id = tuiGenerateId();

  constructor() {
    const el = tuiInjectElement();
    afterNextRender(() => el.closest('tui-dropdown')?.setAttribute('aria-labelledby', this.id));
  }
}
