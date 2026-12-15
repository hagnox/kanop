// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiAppearance,
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiInputNumber, TuiSelect } from '@taiga-ui/kit';
import { TuiCardLarge } from '@taiga-ui/layout';
import { Observable, forkJoin } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { BoardColumnApi } from '../../../core/board/board-column-api';
import { ColumnNamePipe } from '../../../core/board/column-name-pipe';
import { confirmAction } from '../../../core/confirm';
import {
  BoardColumn,
  BoardColumnRequest,
  BoardType,
  COLUMN_CATEGORIES,
  ColumnCategory,
  columnKey,
} from '../../../model/board-column';

type ColumnDraft = BoardColumnRequest;

const NEW_COLUMN: ColumnDraft = { name: '', category: 'IN_PROGRESS', wipLimit: null };

/** Project settings: the ordered columns of one board, grouped by category. */
@Component({
  imports: [
    ColumnNamePipe,
    FormsModule,
    TranslocoPipe,
    TuiAppearance,
    TuiButton,
    TuiCardLarge,
    TuiChevron,
    TuiDataListWrapper,
    TuiHint,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-board-columns-editor',
  styleUrl: './board-columns-editor.scss',
  templateUrl: './board-columns-editor.html',
})
export class BoardColumnsEditor {
  private readonly api = inject(BoardColumnApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly board = input.required<BoardType>();
  readonly editable = input(false);

  protected readonly columns = signal<BoardColumn[]>([]);
  protected readonly drafts = signal<Record<number, ColumnDraft>>({});
  protected readonly busy = signal(false);
  protected readonly categories = COLUMN_CATEGORIES;
  protected readonly newColumn = signal<ColumnDraft>(NEW_COLUMN);
  private readonly translation = toSignal(this.transloco.selectTranslation());
  /** A new function per language, so the selects redraw their value and options on a switch. */
  protected readonly categoryLabel = computed(() => {
    this.translation();
    return (category: ColumnCategory): string =>
      this.transloco.translate(`board.state.${category}`);
  });
  private readonly categoryCounts = computed(() => {
    const counts = new Map<ColumnCategory, number>();
    for (const column of this.columns()) {
      counts.set(column.category, (counts.get(column.category) ?? 0) + 1);
    }
    return counts;
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const board = this.board();
      untracked(() => this.load(projectId, board));
    });
  }

  protected key(column: BoardColumn): string {
    return `kn-board-columns-${this.board()}-${columnKey(this.columns(), column)}`;
  }

  protected lastOfCategory(column: BoardColumn): boolean {
    return (this.categoryCounts().get(column.category) ?? 0) <= 1;
  }

  /** 0-based position of a column among the columns of its category. */
  protected indexInCategory(column: BoardColumn): number {
    return this.columns()
      .filter((other) => other.category === column.category)
      .findIndex((other) => other.id === column.id);
  }

  /** Why a column cannot move that way (i18n key), or null: columns stay grouped by category. */
  protected moveBlocked(column: BoardColumn, direction: -1 | 1): string | null {
    const count = this.categoryCounts().get(column.category) ?? 0;
    if (count <= 1) {
      return 'settings.columns.onlyInCategory';
    }
    const index = this.indexInCategory(column);
    if (direction < 0 && index === 0) {
      return 'settings.columns.firstInCategory';
    }
    return direction > 0 && index === count - 1 ? 'settings.columns.lastInCategory' : null;
  }

  protected edit(column: BoardColumn, change: Partial<ColumnDraft>): void {
    this.drafts.update((all) => ({ ...all, [column.id]: { ...all[column.id], ...change } }));
  }

  protected dirty(column: BoardColumn): boolean {
    const draft = this.drafts()[column.id];
    return (
      draft.name !== column.name ||
      draft.category !== column.category ||
      draft.wipLimit !== column.wipLimit
    );
  }

  protected readonly dirtyColumns = computed(() =>
    this.columns().filter((column) => this.dirty(column)),
  );
  protected readonly canSave = computed(
    () =>
      this.dirtyColumns().length > 0 &&
      this.dirtyColumns().every((column) => this.drafts()[column.id].name.trim()),
  );

  /** One Save for the whole board: every edited row is updated, then the list is reloaded. */
  protected saveAll(): void {
    this.run(
      forkJoin(
        this.dirtyColumns().map((column) =>
          this.api.update(this.projectId(), column.id, this.request(this.drafts()[column.id])),
        ),
      ),
      'settings.columns.saved',
    );
  }

  protected shift(column: BoardColumn, direction: -1 | 1): void {
    this.run(
      this.api.move(this.projectId(), column.id, this.indexInCategory(column) + 1 + direction),
      'settings.columns.moved',
    );
  }

  protected remove(column: BoardColumn): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'settings.columns.deleteTitle',
      'settings.columns.deleteConfirm',
      { name: column.name },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.run(this.api.delete(this.projectId(), column.id), 'settings.columns.deleted'),
    );
  }

  protected add(): void {
    const draft = this.newColumn();
    if (!draft.name.trim()) {
      return;
    }
    this.run(
      this.api.create(this.projectId(), this.board(), this.request(draft)),
      'settings.columns.added',
      () => this.newColumn.set(NEW_COLUMN),
    );
  }

  protected updateNew(change: Partial<ColumnDraft>): void {
    this.newColumn.update((draft) => ({ ...draft, ...change }));
  }

  private request(draft: ColumnDraft): BoardColumnRequest {
    return { name: draft.name.trim(), category: draft.category, wipLimit: draft.wipLimit || null };
  }

  private run(call: Observable<unknown>, successKey: string, after?: () => void): void {
    this.busy.set(true);
    call.subscribe({
      next: () => {
        after?.();
        this.notifications
          .open(this.transloco.translate(successKey), { appearance: 'positive' })
          .subscribe();
        this.load(this.projectId(), this.board());
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  private load(projectId: number, board: BoardType): void {
    this.api.list(projectId, board).subscribe({
      next: (columns) => {
        this.columns.set(columns);
        this.drafts.set(
          Object.fromEntries(
            columns.map((column) => [
              column.id,
              { name: column.name, category: column.category, wipLimit: column.wipLimit },
            ]),
          ),
        );
        this.busy.set(false);
      },
      error: () => this.busy.set(false),
    });
  }
}
