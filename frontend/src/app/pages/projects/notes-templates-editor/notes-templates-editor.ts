// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiNotification } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { NotesApi } from '../../../core/planning/notes-api';
import { ProjectContext } from '../../../core/project/project-context';
import { TemplateList } from '../../../core/settings/template-list';
import { NotesTemplate } from '../../../model/notes';
import { NotesTemplateForm } from '../notes-template-form/notes-template-form';

/**
 * Project settings: the templates of the release and sprint notes. Product Owners and Scrum
 * Masters create, edit and delete them; the other members read them (they generate notes with
 * them from the planning).
 */
@Component({
  imports: [
    NotesTemplateForm,
    PluralKeyPipe,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiCardLarge,
    TuiHint,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-notes-templates-editor',
  styleUrl: './notes-templates-editor.scss',
  templateUrl: './notes-templates-editor.html',
})
export class NotesTemplatesEditor {
  private readonly api = inject(NotesApi);
  private readonly context = inject(ProjectContext);

  readonly projectId = input.required<number>();
  readonly editable = input(false);

  protected readonly list = new TemplateList<NotesTemplate>(() => this.projectId(), {
    list: (projectId) => this.api.list(projectId),
    delete: (projectId, id) => this.api.delete(projectId, id),
    rowTestId: 'kn-notes-template',
    newTestId: 'kn-notes-templates-new',
    nameTestId: 'kn-notes-template-name-input',
    deleteTitle: 'notes.templates.deleteTitle',
    deleteConfirm: 'notes.templates.deleteConfirm',
    deleted: 'notes.templates.deleted',
  });
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  /** Read-only members unfold a template to see its texts and sections. */
  protected readonly expandedId = signal<number | null>(null);

  protected toggle(template: NotesTemplate): void {
    this.expandedId.update((id) => (id === template.id ? null : template.id));
  }
}
