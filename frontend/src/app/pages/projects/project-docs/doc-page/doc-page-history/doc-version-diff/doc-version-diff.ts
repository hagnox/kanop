// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { DocDiffLineKind, DocPageDiff } from '../../../../../../model/doc';

const SIGNS: Record<DocDiffLineKind, string> = {
  SAME: '',
  ADDED: '+',
  REMOVED: '-',
  SKIPPED: '',
  OMITTED: '',
};

/**
 * The changes between two versions of a page, as the server compared them line by line: removed
 * lines on the negative colour, added ones on the positive colour, long unchanged runs folded.
 */
@Component({
  imports: [TranslocoPipe, TuiBlockStatus],
  selector: 'kn-doc-version-diff',
  styleUrl: './doc-version-diff.scss',
  templateUrl: './doc-version-diff.html',
})
export class DocVersionDiff {
  readonly diff = input.required<DocPageDiff>();
  readonly fromTitle = input.required<string>();
  readonly toTitle = input.required<string>();

  protected readonly signs = SIGNS;
  protected readonly counts = computed(() => {
    const lines = this.diff().lines;
    return {
      added: lines.filter((line) => line.kind === 'ADDED').length,
      removed: lines.filter((line) => line.kind === 'REMOVED').length,
    };
  });
  protected readonly bodyChanged = computed(() => this.counts().added + this.counts().removed > 0);
  /** A body changed only in its line endings compares as identical: nothing to show. */
  protected readonly unchanged = computed(() => !this.diff().titleChanged && !this.bodyChanged());
}
