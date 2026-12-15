// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDragMove, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiDataList, TuiDropdown, TuiHintDescribe, TuiIcon } from '@taiga-ui/core';
import { TUI_TREE_CONTENT, TuiTree } from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { DocPageMoveRequest, DocPageNode } from '../../../../model/doc';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { DropList } from '../../../../shared/drop-list/drop-list';
import { DocTreeController } from './doc-tree-controller';
import { DocTreeItemContent } from './doc-tree-item-content/doc-tree-item-content';
import {
  DocTreeNode,
  DropTarget,
  descendantIds,
  dropPosition,
  moveForDrop,
} from '../doc-tree-model';

export interface DocTreeToggle {
  pageId: number;
  open: boolean;
}

export interface DocTreeMove {
  page: DocPageNode;
  request: DocPageMoveRequest;
}

type MenuAction = 'create' | 'rename' | 'moveTo' | 'delete';

const MENU: readonly { action: MenuAction; icon: string; labelKey: string }[] = [
  { action: 'create', icon: '@tui.file-plus', labelKey: 'docs.tree.newSubPage' },
  { action: 'rename', icon: '@tui.pencil', labelKey: 'docs.tree.rename' },
  { action: 'moveTo', icon: '@tui.move', labelKey: 'docs.tree.moveTo' },
  { action: 'delete', icon: '@tui.trash', labelKey: 'common.delete' },
];

/**
 * The page tree (Taiga `TuiTree`), with a menu per page and drag and drop for writers. The rows
 * are cards of one CDK list with sorting off: the drop is placed from the row under the pointer
 * (its upper quarter: before it, middle: inside it, lower quarter: after it), which the CDK's
 * flat sorting cannot express for a tree.
 */
@Component({
  imports: [
    CdkDrag,
    CdkDropList,
    ClampHint,
    DocTreeController,
    DropList,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHintDescribe,
    TuiIcon,
    TuiTree,
  ],
  selector: 'kn-doc-tree',
  providers: [
    { provide: TUI_TREE_CONTENT, useValue: new PolymorpheusComponent(DocTreeItemContent) },
  ],
  styleUrl: './doc-tree.scss',
  templateUrl: './doc-tree.html',
})
export class DocTree {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly tree = input.required<readonly DocTreeNode[]>();
  readonly pages = input.required<readonly DocPageNode[]>();
  readonly expanded = input.required<ReadonlySet<number>>();
  readonly selectedId = input<number | null>(null);
  /** Router commands of the docs home; a page link adds the page id. */
  readonly home = input.required<readonly (string | number)[]>();
  readonly canWrite = input(false);

  readonly toggled = output<DocTreeToggle>();
  readonly opened = output<DocPageNode>();
  readonly create = output<DocPageNode>();
  readonly rename = output<DocPageNode>();
  readonly moveTo = output<DocPageNode>();
  readonly remove = output<DocPageNode>();
  readonly moved = output<DocTreeMove>();

  protected pageLink(pageId: number): (string | number)[] {
    return [...this.home(), pageId];
  }

  protected readonly menu = MENU;
  protected readonly openMenu = signal<number | null>(null);
  protected readonly target = signal<DropTarget | null>(null);
  private readonly dragged = signal<number | null>(null);
  /** The dragged page and its sub-pages: never a drop target. */
  private readonly excluded = computed(() => {
    const id = this.dragged();
    return id === null ? new Set<number>() : descendantIds(this.pages(), id).add(id);
  });

  protected readonly children = (node: DocTreeNode): readonly DocTreeNode[] => node.children;
  protected readonly byId = (_: number, node: DocTreeNode): number => node.page.id;

  protected onToggled(node: DocTreeNode): void {
    this.toggled.emit({ pageId: node.page.id, open: !this.expanded().has(node.page.id) });
  }

  protected setMenu(pageId: number, open: boolean): void {
    this.openMenu.set(open ? pageId : null);
  }

  protected run(action: MenuAction, page: DocPageNode): void {
    this.openMenu.set(null);
    switch (action) {
      case 'create':
        this.create.emit(page);
        break;
      case 'rename':
        this.rename.emit(page);
        break;
      case 'moveTo':
        this.moveTo.emit(page);
        break;
      case 'delete':
        this.remove.emit(page);
        break;
    }
  }

  /** Lined up with the open siblings' chevrons: none to line up with when no top page has any. */
  protected isRootLeaf(node: DocTreeNode): boolean {
    return (
      node.children.length === 0 &&
      this.tree().includes(node) &&
      this.tree().some((root) => root.children.length > 0)
    );
  }

  protected isTarget(pageId: number, position: DropTarget['position']): boolean {
    const target = this.target();
    return target?.pageId === pageId && target.position === position;
  }

  protected onStarted(page: DocPageNode): void {
    this.openMenu.set(null);
    this.dragged.set(page.id);
  }

  protected onMoved(event: CdkDragMove<DocPageNode>): void {
    this.target.set(this.targetAt(event.pointerPosition.x, event.pointerPosition.y));
  }

  /** Also runs for a drag cancelled with Escape, which drops nothing. */
  protected onEnded(): void {
    this.target.set(null);
    this.dragged.set(null);
  }

  protected onDropped(event: CdkDragDrop<unknown>): void {
    const page = event.item.data as DocPageNode;
    const target = this.targetAt(event.dropPoint.x, event.dropPoint.y);
    this.target.set(null);
    this.dragged.set(null);
    if (!target) {
      return;
    }
    const request = moveForDrop(this.pages(), page.id, target, this.expanded().has(target.pageId));
    if (request) {
      this.moved.emit({ page, request });
    }
  }

  /** The row under the point and the part of it, skipping the dragged page and its sub-pages. */
  private targetAt(x: number, y: number): DropTarget | null {
    const excluded = this.excluded();
    for (const row of Array.from(this.host.querySelectorAll<HTMLElement>('[data-doc-row]'))) {
      const pageId = Number(row.dataset['pageId']);
      if (excluded.has(pageId) || row.classList.contains('cdk-drag-placeholder')) {
        continue;
      }
      const rect = row.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return { pageId, position: dropPosition(y, rect.top, rect.bottom) };
      }
    }
    return null;
  }
}
