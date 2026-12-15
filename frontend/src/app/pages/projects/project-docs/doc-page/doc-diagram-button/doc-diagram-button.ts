// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDataList, TuiDropdown, TuiIcon } from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';
import { DocAttachment, DocPage } from '../../../../../model/doc';
import { DocTreeStore } from '../../doc-tree-store';
import { withAttachment } from '../../../../../core/files/attachment-list';
import { attachmentMarkdown } from '../doc-page-attachments/doc-page-attachments';
import { DrawioEditor } from './drawio-editor';

const EXTENSION = '.drawio.svg';

/**
 * Editor toolbar entry for draw.io diagrams: draws a new one or edits one of the page's, and gives
 * the Markdown that shows a new one. Absent while diagrams cannot be drawn (draw.io off, or the
 * doc-diagrams app not active in the project); the diagrams already drawn stay shown.
 */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiChevron, TuiDataList, TuiDropdown, TuiIcon],
  selector: 'kn-doc-diagram-button',
  styleUrl: './doc-diagram-button.scss',
  templateUrl: './doc-diagram-button.html',
})
export class DocDiagramButton {
  private readonly transloco = inject(TranslocoService);
  private readonly store = inject(DocTreeStore);
  private readonly editor = inject(DrawioEditor);

  readonly page = input.required<DocPage>();
  /** The page's attachments: its diagrams are offered for editing, saved ones are kept here. */
  readonly attachments = model<readonly DocAttachment[]>([]);
  /** Markdown to put at the cursor, e.g. `![Diagram](attachment:12)`. */
  readonly inserted = output<string>();

  protected readonly origin = this.editor.origin;
  protected readonly diagrams = computed(() =>
    this.attachments().filter((attachment) => attachment.kind === 'DRAWIO'),
  );
  protected readonly menuOpen = signal(false);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  constructor() {
    this.editor.ensureLoaded();
  }

  protected draw(diagram: DocAttachment | null): void {
    this.menuOpen.set(false);
    const target = this.store.target();
    if (target === null) {
      return;
    }
    let saved: DocAttachment | null = null;
    this.editor
      .open({
        target,
        pageId: this.page().id,
        attachment: diagram,
        name: diagram?.name ?? this.newName(),
      })
      .subscribe({
        next: (attachment) => {
          this.attachments.update((list) => withAttachment(list, attachment));
          saved = attachment;
        },
        // Inserted once the dialog is gone: writing the source focuses it, which gives the
        // keyboard user back the cursor; otherwise the focus goes back to this button.
        complete: () => {
          if (saved && !diagram) {
            this.inserted.emit(attachmentMarkdown(saved));
          } else {
            this.trigger()?.nativeElement.focus();
          }
        },
      });
  }

  /** `diagram-<n>.drawio.svg` with the first number no attachment of the page uses. */
  private newName(): string {
    const base = this.transloco.translate('docs.drawio.fileName');
    const taken = new Set(this.attachments().map((attachment) => attachment.name));
    let number = this.diagrams().length + 1;
    while (taken.has(`${base}-${number}${EXTENSION}`)) {
      number++;
    }
    return `${base}-${number}${EXTENSION}`;
  }
}
