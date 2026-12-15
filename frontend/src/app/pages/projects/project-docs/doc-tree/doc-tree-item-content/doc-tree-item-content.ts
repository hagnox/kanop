// SPDX-License-Identifier: AGPL-3.0-only
import { NgTemplateOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TUI_COMMON_ICONS, TuiButton } from '@taiga-ui/core';
import { type TuiTreeItemContext } from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';
import { DocPageNode } from '../../../../../model/doc';
import { DocTreeController } from '../doc-tree-controller';

/**
 * A page row of the tree with its chevron. Taiga's own chevron is named "More" whatever it does
 * and does not say whether the sub-pages are shown; this one names the page and says it.
 */
@Component({
  imports: [NgTemplateOutlet, TranslocoPipe, TuiButton],
  selector: 'kn-doc-tree-item-content',
  styleUrl: './doc-tree-item-content.scss',
  templateUrl: './doc-tree-item-content.html',
  host: { '[class._expandable]': 'expandable' },
})
export class DocTreeItemContent {
  private readonly controller = inject(DocTreeController);
  protected readonly icons = inject(TUI_COMMON_ICONS);
  protected readonly context = injectContext<TuiTreeItemContext>();
  protected readonly item = this.context.$implicit;

  /** Read at each check: a renamed page keeps its item, and the controller's map is no signal. */
  protected page(): DocPageNode | null {
    return this.controller.nodeOf(this.item)?.page ?? null;
  }

  protected get expandable(): boolean {
    return this.item.isExpandable;
  }

  protected toggle(): void {
    this.controller.toggle(this.item);
  }
}
