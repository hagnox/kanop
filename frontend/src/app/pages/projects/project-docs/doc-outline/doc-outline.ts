// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiDataList } from '@taiga-ui/core';
import { DocOutlineStore, OutlineEntry } from '../doc-outline-store';

/**
 * "On this page": the sections of the open page, the one being read marked. A list of links
 * beside the page, or the options of the header menu below 1280 px. Each link carries the
 * section's `#anchor`, so it can be copied or opened in a new tab.
 */
@Component({
  imports: [RouterLink, TranslocoPipe, TuiDataList],
  selector: 'kn-doc-outline',
  styleUrl: './doc-outline.scss',
  templateUrl: './doc-outline.html',
})
export class DocOutline {
  protected readonly store = inject(DocOutlineStore);

  readonly variant = input<'panel' | 'menu'>('panel');
  /** A section was picked (the menu closes). */
  readonly picked = output<OutlineEntry>();

  protected go(event: MouseEvent, entry: OutlineEntry): void {
    // A modified click opens the link elsewhere: this page does not move.
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    this.store.go(entry);
    this.picked.emit(entry);
  }
}
