// SPDX-License-Identifier: AGPL-3.0-only
import { ElementRef, Injector, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { Observable } from 'rxjs';
import { apiError, errorMessage } from '../api-error';
import { confirmAction } from '../confirm';
import { restoreFocus } from '../focus';

export interface ListedTemplate {
  id: number;
  name: string;
}

/** "New" or the template being edited; null when no editor is open. */
export type TemplateEditing<T> = { kind: 'new' } | { kind: 'edit'; template: T } | null;

export interface TemplateListConfig<T extends ListedTemplate> {
  list: (projectId: number) => Observable<T[]>;
  delete: (projectId: number, id: number) => Observable<void>;
  /** Test id of a row is `<rowTestId>-<id>`, its edit button `<rowTestId>-<id>-edit`. */
  rowTestId: string;
  /** Test id of the "New" button, where the focus falls back. */
  newTestId: string;
  /** Test id of the form's name field, focused when a form opens. */
  nameTestId: string;
  /** Transloco keys of the delete confirmation (with `name`) and of its success notification. */
  deleteTitle: string;
  deleteConfirm: string;
  deleted: string;
}

/**
 * State of a project settings page listing templates edited inline: loading, the open editor,
 * delete with confirmation, and the focus kept on the list after each change. Created in a
 * component's injection context; it (re)loads whenever `projectId` changes.
 */
export class TemplateList<T extends ListedTemplate> {
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly templates = signal<T[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly editing = signal<TemplateEditing<T>>(null);

  constructor(
    private readonly projectId: () => number,
    private readonly config: TemplateListConfig<T>,
  ) {
    effect(() => {
      const id = projectId();
      untracked(() => this.load(id));
    });
  }

  load(projectId = this.projectId(), focusIds: string[] = []): void {
    this.loading.set(true);
    this.failed.set(false);
    this.config.list(projectId).subscribe({
      next: (templates) => {
        this.templates.set(templates);
        this.loading.set(false);
        if (focusIds.length > 0) {
          restoreFocus(this.injector, this.host, focusIds);
        }
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  isEdited(template: T): boolean {
    const editing = this.editing();
    return editing?.kind === 'edit' && editing.template.id === template.id;
  }

  /** Opens the form of a new template or of `template`, with the focus in its name. */
  open(template: T | null = null): void {
    this.editing.set(template ? { kind: 'edit', template } : { kind: 'new' });
    restoreFocus(this.injector, this.host, [this.config.nameTestId]);
  }

  /** The form is gone: the focus returns to the control that opened it. */
  cancelled(): void {
    const editing = this.editing();
    this.editing.set(null);
    restoreFocus(this.injector, this.host, [
      editing?.kind === 'edit' ? this.editTestId(editing.template) : this.config.newTestId,
    ]);
  }

  saved(): void {
    this.editing.set(null);
    this.load();
  }

  remove(template: T): void {
    const focusIds = this.focusAfterRemoval(template);
    confirmAction(
      this.dialogs,
      this.transloco,
      this.config.deleteTitle,
      this.config.deleteConfirm,
      { name: template.name },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.config.delete(this.projectId(), template.id).subscribe({
        next: () => {
          if (this.isEdited(template)) {
            this.editing.set(null);
          }
          this.notifications
            .open(this.transloco.translate(this.config.deleted), { appearance: 'positive' })
            .subscribe();
          this.load(this.projectId(), focusIds);
        },
        error: (error: unknown) =>
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe(),
      }),
    );
  }

  private editTestId(template: ListedTemplate): string {
    return `${this.config.rowTestId}-${template.id}-edit`;
  }

  /** After a delete the focus goes to the next template's edit button, else the previous one's. */
  private focusAfterRemoval(template: T): string[] {
    const list = this.templates();
    const index = list.indexOf(template);
    return [list[index + 1], list[index - 1]]
      .filter((other) => other !== undefined)
      .map((other) => this.editTestId(other))
      .concat(this.config.newTestId);
  }
}
