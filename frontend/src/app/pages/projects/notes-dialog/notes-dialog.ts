// SPDX-License-Identifier: AGPL-3.0-only
import { Clipboard } from '@angular/cdk/clipboard';
import { Component, DOCUMENT, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  type TuiDialogContext,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PolymorpheusComponent, injectContext } from '@taiga-ui/polymorpheus';
import { Subscription } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { saveTextFile } from '../../../core/files/save-text-file';
import { NotesApi } from '../../../core/planning/notes-api';
import { HintWhileClosed } from '../../../shared/hint-while-closed/hint-while-closed';
import { GeneratedNotes, NOTES_MIME_TYPES, NotesTarget, NotesTemplate } from '../../../model/notes';

export interface NotesDialogData {
  projectId: number;
  target: NotesTarget;
  /** Link to the notes templates settings, for the users who may write them; null otherwise. */
  settingsLink: string[] | null;
  /** Release or sprint name, shown in the title. */
  name: string;
}

/**
 * Opens the notes of a release or sprint. No Taiga `label`: Taiga renders it as HTML, and the
 * title holds a user-typed name, so the dialog writes its own title as text.
 */
export function openNotesDialog(dialogs: TuiDialogService, data: NotesDialogData): Subscription {
  return dialogs
    .open<void>(new PolymorpheusComponent(NotesDialog), { size: 'l', data })
    .subscribe();
}

/**
 * Notes of a release or sprint generated with one of the project's templates: preview, copy to
 * the clipboard and download as a file.
 */
@Component({
  imports: [
    HintWhileClosed,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHint,
    TuiLabel,
    TuiSelect,
    TuiSkeleton,
    TuiTextfield,
  ],
  selector: 'kn-notes-dialog',
  styleUrl: './notes-dialog.scss',
  templateUrl: './notes-dialog.html',
})
export class NotesDialog {
  private readonly api = inject(NotesApi);
  private readonly clipboard = inject(Clipboard);
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = injectContext<TuiDialogContext<void, NotesDialogData>>();
  protected readonly data = this.context.data;

  protected readonly templates = signal<NotesTemplate[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly notes = signal<GeneratedNotes | null>(null);
  protected readonly generating = signal(false);
  protected readonly generateError = signal<string | null>(null);
  /** Short spoken result: the preview itself is too long for a live region. */
  protected readonly announcement = signal('');
  protected readonly template = new FormControl<NotesTemplate | null>(null);
  protected readonly templateName = (template: NotesTemplate): string => template.name;
  private generation: Subscription | null = null;

  constructor() {
    this.template.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((template) => this.generate(template));
    this.loadTemplates();
  }

  protected loadTemplates(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.list(this.data.projectId).subscribe({
      next: (templates) => {
        this.templates.set(templates);
        this.loading.set(false);
        this.template.setValue(templates[0] ?? null);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected generate(template = this.template.value): void {
    this.generation?.unsubscribe();
    this.notes.set(null);
    this.generateError.set(null);
    if (template === null) {
      return;
    }
    this.generating.set(true);
    this.generation = this.api
      .generate(this.data.projectId, this.data.target, template.id)
      .subscribe({
        next: (notes) => {
          this.generating.set(false);
          this.notes.set(notes);
          this.announcement.set(this.transloco.translate('notes.previewUpdated'));
        },
        error: (error: unknown) => {
          this.generating.set(false);
          this.generateError.set(errorMessage(this.transloco, apiError(error).code));
        },
      });
  }

  protected copy(notes: GeneratedNotes): void {
    const copied = this.clipboard.copy(notes.text);
    this.notifications
      .open(this.transloco.translate(copied ? 'notes.copied' : 'notes.copyFailed'), {
        appearance: copied ? 'positive' : 'negative',
      })
      .subscribe();
  }

  protected download(notes: GeneratedNotes): void {
    saveTextFile(this.doc, notes.fileName, notes.text, NOTES_MIME_TYPES[notes.format]);
  }

  protected close(): void {
    this.context.$implicit.complete();
  }
}
