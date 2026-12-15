// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint } from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { StoryTemplateApi } from '../../../core/backlog/story-template-api';
import { injectNumberFormat } from '../../../core/i18n/number-format';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { TemplateList } from '../../../core/settings/template-list';
import { catchError, of } from 'rxjs';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmRepository } from '../../../model/scm';
import { StoryTemplate, StoryTemplateTask } from '../../../model/story-template';
import { OwnColorMark } from '../../../shared/own-color-mark/own-color-mark';
import { ownColor } from '../../../core/color/own-color';
import { StoryTemplateForm } from '../story-template-form/story-template-form';

/**
 * Project settings: the story templates of the project. Product Owners and Scrum Masters create,
 * edit and delete them; the other members read them (they apply them from a story).
 */
@Component({
  imports: [
    OwnColorMark,
    PluralKeyPipe,
    StoryTemplateForm,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiCardLarge,
    TuiHint,
    TuiSkeleton,
  ],
  selector: 'kn-story-templates-editor',
  styleUrl: './story-templates-editor.scss',
  templateUrl: './story-templates-editor.html',
})
export class StoryTemplatesEditor {
  private readonly api = inject(StoryTemplateApi);
  private readonly scmApi = inject(ScmApi);

  readonly projectId = input.required<number>();
  readonly editable = input(false);

  protected readonly numberFormat = injectNumberFormat();

  protected readonly list = new TemplateList<StoryTemplate>(() => this.projectId(), {
    list: (projectId) => this.api.list(projectId),
    delete: (projectId, id) => this.api.delete(projectId, id),
    rowTestId: 'kn-story-template',
    newTestId: 'kn-story-templates-new',
    nameTestId: 'kn-story-template-name-input',
    deleteTitle: 'settings.templates.deleteTitle',
    deleteConfirm: 'settings.templates.deleteConfirm',
    deleted: 'settings.templates.deleted',
  });
  /** Read-only members unfold a template to see its tasks. */
  protected readonly expandedId = signal<number | null>(null);
  /** Linked repositories, for the repository of each template task (none when unreadable). */
  protected readonly repositories = signal<ScmRepository[]>([]);
  /** A task without a colour gets no mark, like on the board. */
  protected readonly ownColor = ownColor;

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.loadRepositories(projectId));
    });
  }

  private loadRepositories(projectId: number): void {
    this.scmApi
      .repositories(projectId)
      .pipe(catchError(() => of<ScmRepository[]>([])))
      .subscribe((repositories) => this.repositories.set(repositories));
  }

  protected repositoryPath(task: StoryTemplateTask): string | null {
    return task.repositoryId === null
      ? null
      : (this.repositories().find(({ id }) => id === task.repositoryId)?.fullPath ?? null);
  }

  protected toggle(template: StoryTemplate): void {
    this.expandedId.update((id) => (id === template.id ? null : template.id));
  }
}
