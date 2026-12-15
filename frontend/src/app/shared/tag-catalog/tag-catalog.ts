// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiBadge, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { Observable, switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../core/api-error';
import { TagApi } from '../../core/backlog/tag-api';
import { TagStore } from '../../core/backlog/tag-store';
import { readableTextColor } from '../../core/color/note-color';
import { confirmAction } from '../../core/confirm';
import { restoreFocus } from '../../core/focus';
import { pluralKey } from '../../core/i18n/plural';
import { Tag, TagUsage } from '../../model/tag';
import { TagForm } from '../tag-form/tag-form';

/** "New" or the tag being edited; null when no editor is open. */
type Editing = { kind: 'new' } | { kind: 'edit'; tag: Tag } | null;

/**
 * The tags one scope manages: a project's own tags (with the global ones listed read-only below)
 * or, without a project, the global tags of the instance.
 */
@Component({
  imports: [
    TagForm,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiHint,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-tag-catalog',
  templateUrl: './tag-catalog.html',
  styleUrl: './tag-catalog.scss',
})
export class TagCatalog {
  private readonly api = inject(TagApi);
  private readonly store = inject(TagStore);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Null for the global tags of the instance. */
  readonly projectId = input.required<number | null>();
  readonly editable = input(false);

  protected readonly all = signal<Tag[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly editing = signal<Editing>(null);

  /** The tags this scope manages; a project also lists the global ones, which it cannot change. */
  protected readonly own = computed(() =>
    this.all().filter((tag) => (this.projectId() === null) === (tag.scope === 'GLOBAL')),
  );
  protected readonly globals = computed(() =>
    this.projectId() === null ? [] : this.all().filter((tag) => tag.scope === 'GLOBAL'),
  );

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.load(projectId));
    });
  }

  protected load(projectId = this.projectId(), focusIds: string[] = []): void {
    this.loading.set(true);
    this.failed.set(false);
    const call: Observable<Tag[]> =
      projectId === null ? this.api.listGlobal() : this.api.list(projectId, undefined, true);
    call.subscribe({
      next: (tags) => {
        this.all.set(tags);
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

  protected textColor(tag: Tag): string {
    return readableTextColor(tag.color);
  }

  protected isEdited(tag: Tag): boolean {
    const editing = this.editing();
    return editing?.kind === 'edit' && editing.tag.id === tag.id;
  }

  protected onCancelled(): void {
    const editing = this.editing();
    this.editing.set(null);
    restoreFocus(this.injector, this.host, [
      editing?.kind === 'edit' ? `kn-tag-${editing.tag.id}-edit` : 'kn-tag-catalog-new',
    ]);
  }

  protected onSaved(tag: Tag): void {
    this.editing.set(null);
    this.store.refresh(this.projectId());
    this.load(this.projectId(), [`kn-tag-${tag.id}-edit`]);
  }

  /** The confirmation says how many items lose the tag, read just before asking. */
  protected remove(tag: Tag): void {
    const projectId = this.projectId();
    const focusIds = this.focusAfterRemoval(tag);
    this.api
      .usage(projectId, tag.id)
      .pipe(
        switchMap((usage) =>
          confirmAction(
            this.dialogs,
            this.transloco,
            'tags.catalog.deleteTitle',
            this.isUnused(usage) ? 'tags.catalog.deleteUnused' : 'tags.catalog.deleteConfirm',
            { name: tag.name, ...this.usageTexts(usage) },
            'common.delete',
            'primary-destructive',
          ),
        ),
        switchMap(() => this.api.delete(projectId, tag.id)),
      )
      .subscribe({
        next: () => {
          if (this.isEdited(tag)) {
            this.editing.set(null);
          }
          this.notifications
            .open(this.transloco.translate('tags.catalog.deleted', { name: tag.name }), {
              appearance: 'positive',
            })
            .subscribe();
          this.store.refresh(projectId);
          this.load(projectId, focusIds);
        },
        error: (error: unknown) =>
          this.notifications
            .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
            .subscribe(),
      });
  }

  private isUnused(usage: TagUsage): boolean {
    return usage.stories + usage.tasks + usage.features === 0;
  }

  private usageTexts(usage: TagUsage): Record<string, string> {
    const text = (base: string, count: number) =>
      this.transloco.translate(pluralKey(this.transloco, `tags.catalog.${base}`, count), {
        count,
      });
    return {
      stories: text('stories', usage.stories),
      tasks: text('tasks', usage.tasks),
      features: text('features', usage.features),
    };
  }

  /** After a delete the focus goes to the next tag's edit button, else the previous one's. */
  private focusAfterRemoval(tag: Tag): string[] {
    const list = this.own();
    const index = list.indexOf(tag);
    return [list[index + 1], list[index - 1]]
      .filter((other) => other !== undefined)
      .map((other) => `kn-tag-${other.id}-edit`)
      .concat('kn-tag-catalog-new');
  }
}
