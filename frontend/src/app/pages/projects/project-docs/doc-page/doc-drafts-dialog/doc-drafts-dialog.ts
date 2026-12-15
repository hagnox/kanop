// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, type TuiDialogContext } from '@taiga-ui/core';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';

/** `save` saves every open section, `discard` drops them all; closing the dialog stays. */
export type DocDraftsChoice = 'save' | 'discard';

export interface DocDraftsData {
  /** The names of the sections with unsaved changes, as their editors title them. */
  readonly sections: readonly string[];
}

/** Sections of the page are open with unsaved changes: what to do with all of them at once. */
@Component({
  imports: [TranslocoPipe, TuiAutoFocus, TuiButton, TuiForm],
  selector: 'kn-doc-drafts-dialog',
  styleUrl: './doc-drafts-dialog.scss',
  templateUrl: './doc-drafts-dialog.html',
})
export class DocDraftsDialog {
  protected readonly context = injectContext<TuiDialogContext<DocDraftsChoice, DocDraftsData>>();
  protected readonly data = this.context.data;
}
