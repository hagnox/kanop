// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { DocContainer } from '../../../../core/docs/doc-container';
import { DocTreeActions } from '../doc-tree-actions';
import { DocTreeStore } from '../doc-tree-store';

/**
 * The docs space without an open page: the first page of the tree replaces it as soon as the tree
 * is loaded, so it only ever shows the empty state of a space without pages.
 */
@Component({
  imports: [TranslocoPipe, TuiBlockStatus, TuiButton],
  selector: 'kn-docs-home',
  styleUrl: './docs-home.scss',
  templateUrl: './docs-home.html',
})
export class DocsHome {
  protected readonly store = inject(DocTreeStore);
  protected readonly actions = inject(DocTreeActions);
  private readonly container = inject(DocContainer);
  protected readonly canWrite = this.container.canWrite;
  protected readonly emptyKey = computed(() => {
    const space = this.container.kind === 'space';
    if (this.canWrite()) {
      return space ? 'spaces.emptyPagesWriter' : 'docs.tree.emptyWriter';
    }
    return space ? 'spaces.emptyPagesReader' : 'docs.tree.emptyReader';
  });
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    effect(() => {
      const first = this.store.loading() ? undefined : this.store.tree()[0];
      if (first) {
        // Replaces the address: Back leaves the docs instead of landing here and moving on again.
        untracked(() =>
          this.router.navigate([first.page.id], { relativeTo: this.route, replaceUrl: true }),
        );
      }
    });
  }
}
