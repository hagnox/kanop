// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, output, untracked } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiError, TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiFileLike, TuiFiles, TuiSkeleton } from '@taiga-ui/kit';
import { AttachmentApi } from '../../core/attachments/attachment-api';
import { appUrl } from '../../core/app-url';
import { onProjectEvents } from '../../core/events/live-events';
import { AttachmentList } from '../../core/files/attachment-list';
import { provideFileSizeUnits } from '../../core/files/file-size-units';
import { DateTimePipe } from '../../core/i18n/date-time-pipe';
import { ATTACHMENT_MAX_BYTES, AttachmentTarget, ItemAttachment } from '../../model/attachment';
import { userName } from '../../model/user';

/** Codes of a refused file, shown under the file field rather than as a notification. */
const UPLOAD_ERRORS = new Set([
  'ATTACHMENT_EMPTY',
  'ATTACHMENT_TOO_LARGE',
  'ATTACHMENT_QUOTA_EXCEEDED',
]);

/**
 * The files attached to a story, task, feature, release or sprint: listed with their size and
 * author, downloaded from their name, added by the button or by dropping a file on the field,
 * deleted after a confirmation. The list follows other people's changes live.
 */
@Component({
  imports: [
    DateTimePipe,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiError,
    TuiFiles,
    TuiHint,
    TuiIcon,
    TuiSkeleton,
  ],
  selector: 'kn-attachments',
  providers: [provideFileSizeUnits()],
  styleUrl: './attachments.scss',
  templateUrl: './attachments.html',
})
export class Attachments {
  private readonly api = inject(AttachmentApi);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly target = input.required<AttachmentTarget>();
  /** The reader may add and delete attachments. */
  readonly writable = input(false);
  /** The number of attachments, once read and after each change. */
  readonly countChange = output<number>();
  /**
   * This person added or deleted a file here. Pages skip the live events of their own changes, so
   * the host reloads what else shows the count (the cards).
   */
  readonly changedHere = output<void>();

  private readonly targetType = computed(() => this.target().type);
  private readonly targetId = computed(() => this.target().id);
  protected readonly maxFileSize = ATTACHMENT_MAX_BYTES;
  /** Ids of the field's messages, unique per item so that two panels never share them. */
  protected readonly ids = computed(() => {
    const base = `kn-attachments-${this.targetType().toLowerCase()}-${this.targetId()}`;
    return { error: `${base}-upload-error`, hint: `${base}-hint` };
  });
  protected readonly list = new AttachmentList<ItemAttachment>({
    keys: 'attachments',
    uploadErrors: UPLOAD_ERRORS,
    notFound: 'ATTACHMENT_NOT_FOUND',
    refused: () => this.transloco.translate('attachments.tooLarge'),
    add: (file) => this.api.add(this.projectId(), this.target(), file),
    delete: (attachment) => this.api.delete(this.projectId(), attachment.id),
    shows: (attachment) =>
      attachment.targetType === this.targetType() && attachment.targetId === this.targetId(),
    focusAfterDelete: (host, next) =>
      next === null
        ? host.querySelector<HTMLElement>('[data-testid="kn-attachments-input"]')
        : host.querySelector<HTMLElement>(
            `[data-testid="kn-attachment-${next}"] [data-testid="kn-attachment-download"]`,
          ),
    countChanged: (count) => this.countChange.emit(count),
    changedHere: () => this.changedHere.emit(),
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const target = { type: this.targetType(), id: this.targetId() };
      untracked(() => this.load(projectId, target));
    });
    onProjectEvents(this.projectId, 'attachment', (event) =>
      this.list.onEvent(event, () => this.retry()),
    );
  }

  protected fileOf(attachment: ItemAttachment): TuiFileLike {
    return {
      name: attachment.name,
      size: attachment.size,
      type: attachment.contentType,
      src: this.downloadUrl(attachment),
    };
  }

  protected iconOf(attachment: ItemAttachment): string {
    return attachment.contentType.startsWith('image/') ? '@tui.image' : '@tui.file-text';
  }

  protected author(attachment: ItemAttachment): string {
    return attachment.createdBy ? userName(attachment.createdBy) : '';
  }

  protected downloadUrl(attachment: ItemAttachment): string {
    return appUrl(attachment.contentUrl);
  }

  protected retry(): void {
    this.load(this.projectId(), this.target());
  }

  private load(projectId: number, target: AttachmentTarget): void {
    this.list.items.set([]);
    this.list.load(
      this.api.list(projectId, target),
      () =>
        projectId === this.projectId() &&
        target.type === this.targetType() &&
        target.id === this.targetId(),
    );
  }
}
