// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, model, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DocAttachment, DocPage, DocReference } from '../../../../../model/doc';
import { DocPageEditor } from '../doc-page-editor/doc-page-editor';
import { SectionEditDraft } from '../doc-section-drafts';
import { DocSectionFrame } from '../doc-section-frame/doc-section-frame';

let nextId = 0;

/**
 * One section of a page edited at its place in the page: the page's own editor (source, toolbar,
 * preview) on that section's text, with its own Save and Cancel. Its text lives in the draft, so
 * that the page can save it or count it as unsaved without this component.
 */
@Component({
  imports: [DocPageEditor, DocSectionFrame, TranslocoPipe],
  selector: 'kn-doc-section-inline-editor',
  styleUrl: './doc-section-inline-editor.scss',
  templateUrl: './doc-section-inline-editor.html',
  host: {
    role: 'group',
    '[attr.aria-labelledby]': 'titleId',
    '[attr.data-testid]':
      "'kn-doc-section-editor-' + (draft().target.intro ? 'intro' : draft().target.anchor)",
    '(keydown.escape)': 'cancel.emit()',
  },
})
export class DocSectionInlineEditor {
  readonly draft = input.required<SectionEditDraft>();
  readonly page = input.required<DocPage>();
  readonly references = input<readonly DocReference[]>([]);
  readonly attachmentUrl = input<((id: number) => string) | null>(null);
  readonly attachments = model<readonly DocAttachment[]>([]);
  readonly save = output<void>();
  readonly cancel = output<void>();
  readonly picked = output<DocReference>();

  protected readonly titleId = `kn-doc-section-editor-title-${++nextId}`;
}
