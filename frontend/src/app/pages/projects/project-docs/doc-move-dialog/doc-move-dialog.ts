// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  type TuiDialogContext,
  TuiDropdown,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiSelect } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { DocPageMoveRequest, DocPageNode } from '../../../../model/doc';
import { allowedParents, buildTree, DocTreeNode, isSamePlace, siblingsOf } from '../doc-tree-model';

export interface DocMoveData {
  pages: readonly DocPageNode[];
  page: DocPageNode;
}

interface ParentOption {
  key: string;
  label: string;
  depth: number;
}

interface PositionOption {
  key: string;
  label: string;
  rank: number;
}

const ROOT = 'root';
const FIRST = 'first';
const LAST = 'last';

/**
 * Keyboard alternative to dragging a page in the tree: the new parent (or the top level) and the
 * place among its sub-pages. The parents offered exclude the page and its own sub-pages.
 */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiForm,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-doc-move-dialog',
  styleUrl: './doc-move-dialog.scss',
  templateUrl: './doc-move-dialog.html',
})
export class DocMoveDialog {
  private readonly context = injectContext<TuiDialogContext<DocPageMoveRequest, DocMoveData>>();
  private readonly transloco = inject(TranslocoService);
  protected readonly data = this.context.data;
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly parents = computed<ParentOption[]>(() => {
    this.translation();
    const allowed = allowedParents(this.data.pages, this.data.page.id);
    const options: ParentOption[] = [
      { key: ROOT, label: this.transloco.translate('docs.tree.topLevel'), depth: 0 },
    ];
    const walk = (nodes: readonly DocTreeNode[], depth: number) => {
      for (const node of nodes) {
        options.push({ key: String(node.page.id), label: node.page.title, depth });
        walk(node.children, depth + 1);
      }
    };
    walk(buildTree(allowed), 1);
    return options;
  });

  protected readonly parent = signal(keyOf(this.data.page.parentId));
  private readonly parentId = computed(() =>
    this.parent() === ROOT ? null : Number(this.parent()),
  );

  protected readonly positions = computed<PositionOption[]>(() => {
    this.translation();
    const siblings = siblingsOf(this.data.pages, this.parentId()).filter(
      (page) => page.id !== this.data.page.id,
    );
    return [
      { key: FIRST, label: this.transloco.translate('docs.tree.positionFirst'), rank: 1 },
      ...siblings.slice(0, -1).map((sibling, index) => ({
        key: String(sibling.id),
        label: this.transloco.translate('docs.tree.positionAfter', { title: sibling.title }),
        rank: index + 2,
      })),
      ...(siblings.length > 0
        ? [
            {
              key: LAST,
              label: this.transloco.translate('docs.tree.positionLast'),
              rank: siblings.length + 1,
            },
          ]
        : []),
    ];
  });

  protected readonly position = signal(this.initialPosition());

  protected readonly request = computed<DocPageMoveRequest>(() => {
    const options = this.positions();
    const chosen = options.find((option) => option.key === this.position()) ?? options.at(-1)!;
    return { parentId: this.parentId(), rank: chosen.rank };
  });
  protected readonly unchanged = computed(() =>
    isSamePlace(this.data.pages, this.data.page, this.request()),
  );

  protected readonly parentLabel = (key: string): string =>
    this.parents().find((option) => option.key === key)?.label ?? '';
  protected readonly positionLabel = (key: string): string =>
    this.positions().find((option) => option.key === key)?.label ?? '';

  protected selectParent(key: string): void {
    this.parent.set(key);
    this.position.set(
      key === keyOf(this.data.page.parentId)
        ? this.initialPosition()
        : this.positions().at(-1)!.key,
    );
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.unchanged()) {
      this.context.completeWith(this.request());
    }
  }

  /** The page's current place: first, or after its previous sibling. */
  private initialPosition(): string {
    const siblings = siblingsOf(this.data.pages, this.data.page.parentId);
    const index = siblings.findIndex((page) => page.id === this.data.page.id);
    if (index <= 0) {
      return FIRST;
    }
    return index === siblings.length - 1 ? LAST : String(siblings[index - 1].id);
  }
}

function keyOf(parentId: number | null): string {
  return parentId === null ? ROOT : String(parentId);
}
