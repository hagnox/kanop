// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, type TuiDialogContext } from '@taiga-ui/core';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';

/**
 * `reload` drops the edits for the saved version, `overwrite` saves them over it, `copy` puts
 * them on the clipboard and then reloads.
 */
export type DocConflictChoice = 'reload' | 'overwrite' | 'copy';

export interface DocConflictData {
  /** Who saved the page in the meantime, null when unknown. */
  actor: string | null;
  currentVersion: number;
  /** Only one section was edited: overwriting replaces that section, not the page. */
  section?: boolean;
  /** A new section was being added: overwriting adds it anyway, after the section as it is now. */
  insert?: boolean;
}

/** Someone saved the page since it was opened for editing: what to do with the edits. */
@Component({
  imports: [TranslocoPipe, TuiAutoFocus, TuiButton, TuiForm],
  selector: 'kn-doc-conflict-dialog',
  styleUrl: './doc-conflict-dialog.scss',
  templateUrl: './doc-conflict-dialog.html',
})
export class DocConflictDialog {
  protected readonly context =
    injectContext<TuiDialogContext<DocConflictChoice, DocConflictData>>();
  protected readonly data = this.context.data;
}
