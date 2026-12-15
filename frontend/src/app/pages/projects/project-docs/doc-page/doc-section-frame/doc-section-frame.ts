// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';

/**
 * The card of an editor open in the flow of a page (a section, a new section): its title above,
 * the editor's fields projected in between, Cancel and Save below.
 */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiButtonLoading],
  selector: 'kn-doc-section-frame',
  styleUrl: './doc-section-frame.scss',
  templateUrl: './doc-section-frame.html',
})
export class DocSectionFrame {
  /** Id of the title, which names the editor's group. */
  readonly titleId = input.required<string>();
  /** Prefix of the title's and buttons' test ids. */
  readonly testId = input.required<string>();
  readonly saving = input(false);
  readonly saveLabel = input.required<string>();
  readonly saveIcon = input('');
  readonly save = output<void>();
  readonly cancel = output<void>();
}
