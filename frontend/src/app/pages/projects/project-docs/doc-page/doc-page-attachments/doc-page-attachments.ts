// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiError, TuiHint, TuiTitle } from '@taiga-ui/core';
import { TuiFileLike, TuiFiles, TuiSkeleton } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';
import { appUrl } from '../../../../../core/app-url';
import { AttachmentList } from '../../../../../core/files/attachment-list';
import { provideFileSizeUnits } from '../../../../../core/files/file-size-units';
import { DocApi } from '../../../../../core/docs/doc-api';
import { DocContainer } from '../../../../../core/docs/doc-container';
import { DocTarget, sameTarget } from '../../../../../core/docs/doc-target';
import { DateTimePipe } from '../../../../../core/i18n/date-time-pipe';
import { DOC_ATTACHMENT_MAX_BYTES, DocAttachment, DocPage } from '../../../../../model/doc';
import { userName } from '../../../../../model/user';
import { DocTreeStore } from '../../doc-tree-store';
import { DrawioEditor } from '../doc-diagram-button/drawio-editor';

/** What the panel uploads; draw.io diagrams come from the diagram editor. The server checks the bytes. */
export const DOC_IMAGE_ACCEPT = 'image/png,image/jpeg';

/** Codes of a refused file, shown under the file field rather than as a notification. */
const UPLOAD_ERRORS = new Set([
  'DOC_ATTACHMENT_TYPE',
  'DOC_ATTACHMENT_TOO_LARGE',
  'DOC_ATTACHMENT_INVALID',
  'DOC_QUOTA_EXCEEDED',
]);

/** The Markdown that shows an attachment; the label is the file name, escaped for the brackets. */
export function attachmentMarkdown(attachment: Pick<DocAttachment, 'id' | 'name'>): string {
  const label = attachment.name.replace(/[\\[\]]/g, (char) => `\\${char}`);
  return `![${label}](attachment:${attachment.id})`;
}

/** Ids of the page's draw.io diagrams, which the page shows on a light canvas. */
export function drawingIds(attachments: readonly DocAttachment[]): ReadonlySet<number> {
  return new Set(
    attachments.filter((attachment) => attachment.kind === 'DRAWIO').map(({ id }) => id),
  );
}

/**
 * The URL of `attachment:<id>` for the page's own attachments, with the content version so that a
 * replaced diagram is fetched again. Any other id gets none: the page shows the image's label, as
 * it does once an attachment is deleted.
 */
export function attachmentUrls(attachments: readonly DocAttachment[]): (id: number) => string {
  const known = new Map(attachments.map((attachment) => [attachment.id, attachment.contentUrl]));
  return (id) => {
    const url = known.get(id);
    return url ? appUrl(url) : '';
  };
}

/**
 * The files attached to a page: images and draw.io diagrams the body shows. Writers add PNG or
 * JPEG images, edit diagrams (while they can be drawn) and delete attachments; while the page is
 * edited, an attachment can be inserted at the cursor. The list follows other people's changes live.
 */
@Component({
  imports: [
    DateTimePipe,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiError,
    TuiFiles,
    TuiHeader,
    TuiHint,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-doc-page-attachments',
  providers: [provideFileSizeUnits()],
  styleUrl: './doc-page-attachments.scss',
  templateUrl: './doc-page-attachments.html',
})
export class DocPageAttachments {
  private readonly api = inject(DocApi);
  private readonly transloco = inject(TranslocoService);
  private readonly container = inject(DocContainer);
  private readonly target = inject(DocTreeStore).target;
  private readonly drawio = inject(DrawioEditor);

  readonly page = input.required<DocPage>();
  /** The reader may add and delete attachments. */
  readonly writable = input(false);
  /** The page is being edited: attachments can be inserted at the cursor. */
  readonly editing = input(false);
  /** The page's attachments, kept by the panel; the page renders its images from them. */
  readonly attachments = model<readonly DocAttachment[]>([]);
  /** Markdown to put at the cursor of the editor. */
  readonly inserted = output<string>();

  private readonly pageId = computed(() => this.page().id);
  protected readonly accept = DOC_IMAGE_ACCEPT;
  protected readonly maxFileSize = DOC_ATTACHMENT_MAX_BYTES;
  protected readonly canDraw = computed(() => this.drawio.origin() !== null);
  protected readonly list = new AttachmentList<DocAttachment>({
    keys: 'docs.attachments',
    uploadErrors: UPLOAD_ERRORS,
    notFound: 'DOC_ATTACHMENT_NOT_FOUND',
    refused: (check) => this.transloco.translate(`docs.attachments.refused.${check}`),
    items: this.attachments,
    add: (file) => {
      const target = this.target();
      return target === null ? null : this.api.addAttachment(target, this.page().id, file, 'IMAGE');
    },
    delete: (attachment) => {
      const target = this.target();
      return target === null ? null : this.api.deleteAttachment(target, attachment.id);
    },
    shows: (attachment) => attachment.pageId === this.page().id,
    focusAfterDelete: (host, next) =>
      next === null
        ? host.querySelector<HTMLElement>('#kn-doc-attachments-title')
        : host.querySelector<HTMLElement>(
            `[data-testid="kn-doc-attachment-${next}"] [data-testid="kn-doc-attachment-open-link"]`,
          ),
  });

  constructor() {
    this.drawio.ensureLoaded();
    effect(() => {
      const target = this.target();
      const pageId = this.pageId();
      untracked(() => {
        this.attachments.set([]);
        if (target !== null) {
          this.load(target, pageId);
        }
      });
    });
    this.container.onEvents('docAttachment', (event, target) =>
      this.list.onEvent(event, () => this.load(target, this.page().id)),
    );
  }

  protected fileOf(attachment: DocAttachment): TuiFileLike {
    return {
      name: attachment.name,
      size: attachment.size,
      type: attachment.contentType,
      src: appUrl(attachment.contentUrl),
    };
  }

  protected editor(attachment: DocAttachment): string {
    return attachment.updatedBy ? userName(attachment.updatedBy) : '';
  }

  protected openUrl(attachment: DocAttachment): string {
    return appUrl(attachment.contentUrl);
  }

  protected retry(): void {
    const target = this.target();
    if (target !== null) {
      this.load(target, this.page().id);
    }
  }

  protected insert(attachment: DocAttachment): void {
    this.inserted.emit(attachmentMarkdown(attachment));
  }

  protected editDiagram(attachment: DocAttachment, button: HTMLElement): void {
    const target = this.target();
    if (target === null) {
      return;
    }
    this.drawio
      .open({ target, pageId: attachment.pageId, attachment, name: attachment.name })
      .subscribe({
        next: (saved) => this.list.keep(saved),
        complete: () => button.focus(),
      });
  }

  private load(target: DocTarget, pageId: number): void {
    this.list.load(
      this.api.listAttachments(target, pageId),
      () => this.page().id === pageId && sameTarget(this.target(), target),
    );
  }
}
