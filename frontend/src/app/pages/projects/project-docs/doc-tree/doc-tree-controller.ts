// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, effect, input, output } from '@angular/core';
import { tuiProvide } from '@taiga-ui/cdk';
import {
  TUI_TREE_ACCESSOR,
  TUI_TREE_CONTROLLER,
  type TuiTreeAccessor,
  type TuiTreeController,
  type TuiTreeItem,
} from '@taiga-ui/kit';
import { DocTreeNode } from '../doc-tree-model';

/**
 * Open state of the page tree, read from the ids of the open pages. Taiga's `[tuiTreeController][map]`
 * re-reads its map only on `ngDoCheck`, which a zoneless app does not run for tree items whose view
 * did not change: a page opened from outside the tree (restored state, new sub-page, page in the
 * address) stayed closed. This controller tells every item to read its state again when the ids
 * change, and each new item once it is registered.
 */
@Directive({
  selector: '[knDocTreeController]',
  providers: [
    tuiProvide(TUI_TREE_ACCESSOR, DocTreeController),
    tuiProvide(TUI_TREE_CONTROLLER, DocTreeController),
  ],
})
export class DocTreeController implements TuiTreeAccessor<DocTreeNode>, TuiTreeController {
  readonly expanded = input.required<ReadonlySet<number>>({ alias: 'knDocTreeController' });
  /** A chevron was clicked: the node whose open state the owner should flip. */
  readonly toggled = output<DocTreeNode>();

  private readonly items = new Map<TuiTreeItem, DocTreeNode>();

  constructor() {
    effect(() => {
      this.expanded();
      for (const item of this.items.keys()) {
        item.checkChanges();
      }
    });
  }

  register(item: TuiTreeItem, value: DocTreeNode): void {
    this.items.set(item, value);
    // The item read its state before it was registered; read it again outside this hook.
    void Promise.resolve().then(() => item.checkChanges());
  }

  unregister(item: TuiTreeItem): void {
    this.items.delete(item);
  }

  /** The page node an item shows, once the item is registered. */
  nodeOf(item: TuiTreeItem): DocTreeNode | undefined {
    return this.items.get(item);
  }

  isExpanded(item: TuiTreeItem): boolean {
    const node = this.items.get(item);
    return !!node && this.expanded().has(node.page.id);
  }

  toggle(item: TuiTreeItem): void {
    const node = this.items.get(item);
    if (node) {
      this.toggled.emit(node);
    }
  }
}
