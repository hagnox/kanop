// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, Directive, inject } from '@angular/core';
import { TuiRectAccessor, tuiAsViewport } from '@taiga-ui/core';

/**
 * Dropdowns and hints opened inside this element stay in the part of the window under the fixed
 * shell header: Taiga measures the room above a field from the viewport it injects, so a list
 * opening upward stops below the header instead of covering it.
 */
@Directive({
  selector: '[knBelowHeader]',
  providers: [tuiAsViewport(BelowHeader)],
})
export class BelowHeader implements TuiRectAccessor {
  private readonly doc = inject(DOCUMENT);

  // Not 'window': Taiga only uses CSS anchor positioning with the window viewport, and that mode
  // ignores this accessor.
  readonly type = 'below-header';

  getClientRect(): DOMRect {
    const win = this.doc.defaultView;
    const width = win?.innerWidth ?? 0;
    const bottom = win?.innerHeight ?? 0;
    const header = this.doc.querySelector('header[tuiNavigationHeader]');
    const top = Math.min(Math.max(header?.getBoundingClientRect().bottom ?? 0, 0), bottom);
    const rect = { x: 0, y: top, top, left: 0, right: width, bottom, width, height: bottom - top };
    return { ...rect, toJSON: () => rect };
  }
}
