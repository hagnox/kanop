// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, TemplateRef, inject } from '@angular/core';

/**
 * Content of the page header's "..." menu: a `tui-data-list` of the page's secondary actions on an
 * `ng-template`. The header owns the button and closes the menu after any click inside it.
 */
@Directive({
  selector: 'ng-template[knPageMenu]',
})
export class PageMenu {
  readonly template = inject(TemplateRef);
}
