// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiHintHover,
  TuiIcon,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { switchMap } from 'rxjs';
import { apiError, errorMessage } from '../../../../core/api-error';
import { SavedFilterApi } from '../../../../core/backlog/saved-filter-api';
import { confirmAction } from '../../../../core/confirm';
import { StoryFilters } from '../../../../model/backlog';
import {
  SavedFilter,
  sameCriteria,
  savedCriteria,
  storyFilters,
} from '../../../../model/saved-filter';
import {
  SavedFilterDialog,
  SavedFilterDialogData,
} from '../saved-filter-dialog/saved-filter-dialog';

const DIALOG = new PolymorpheusComponent(SavedFilterDialog);

/**
 * Saved filters of the backlog bar: a menu that applies a shared or an own filter and saves the
 * current criteria; the applied filter shows its name on the button and, when the caller may change
 * it, rename and delete buttons beside it.
 */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiChevron, TuiDataList, TuiDropdown, TuiHint, TuiIcon],
  selector: 'kn-saved-filters',
  styleUrl: './saved-filters.scss',
  templateUrl: './saved-filters.html',
})
export class SavedFilters {
  private readonly api = inject(SavedFilterApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly filters = input.required<StoryFilters>();
  /** The bar has at least one criterion set. */
  readonly filtering = input(false);
  /** A member of a project that is not archived. */
  readonly canSave = input(false);
  /** Product Owner or Scrum Master. */
  readonly canShare = input(false);
  readonly apply = output<StoryFilters>();

  protected readonly open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly nameHint = viewChild.required('name', { read: TuiHintHover });
  private readonly appliedId = signal<number | null>(null);

  constructor() {
    // A hint shown by hovering the cut name would stay over the menu opened by the click.
    effect(() => {
      if (this.open()) {
        this.nameHint().close();
      }
    });
  }

  protected readonly saved = rxResource({
    params: () => this.projectId(),
    stream: ({ params }) => this.api.list(params),
  });
  protected readonly list = computed(() => (this.saved.hasValue() ? this.saved.value() : []));
  protected readonly shared = computed(() => this.list().filter((filter) => filter.shared));
  protected readonly own = computed(() => this.list().filter((filter) => !filter.shared));
  private readonly criteria = computed(() => savedCriteria(this.filters()));
  /** The applied filter while the bar still shows its criteria. */
  protected readonly active = computed(
    () =>
      this.list().find(
        (filter) => filter.id === this.appliedId() && sameCriteria(filter, this.criteria()),
      ) ?? null,
  );
  protected readonly canSaveCurrent = computed(
    () => this.canSave() && this.filtering() && this.active() === null,
  );

  protected choose(filter: SavedFilter): void {
    this.open.set(false);
    this.appliedId.set(filter.id);
    this.apply.emit(storyFilters(filter));
  }

  protected saveCurrent(): void {
    this.open.set(false);
    this.edit({ criteria: this.criteria() });
  }

  protected rename(filter: SavedFilter): void {
    this.edit({ criteria: savedCriteria(storyFilters(filter)), filter });
  }

  protected remove(filter: SavedFilter): void {
    // The dialog gives focus back to what had it on open; the delete button may be gone by then.
    this.trigger().nativeElement.focus();
    confirmAction(
      this.dialogs,
      this.transloco,
      'backlog.savedFilters.deleteTitle',
      'backlog.savedFilters.deleteContent',
      { name: filter.name },
      'common.delete',
      'primary-destructive',
    )
      .pipe(switchMap(() => this.api.delete(this.projectId(), filter.id)))
      .subscribe({
        next: () => {
          this.appliedId.set(null);
          this.saved.reload();
          this.notify('backlog.savedFilters.deleted', filter.name);
        },
        error: (error: unknown) => this.failed(error, 'backlog.savedFilters.deleteFailed'),
      });
  }

  private edit(data: Omit<SavedFilterDialogData, 'projectId' | 'canShare'>): void {
    this.dialogs
      .open<SavedFilter>(DIALOG, {
        label: this.transloco.translate(
          data.filter ? 'backlog.savedFilters.editTitle' : 'backlog.savedFilters.saveTitle',
        ),
        size: 's',
        data: {
          ...data,
          projectId: this.projectId(),
          canShare: this.canShare(),
        } satisfies SavedFilterDialogData,
      })
      .subscribe((saved) => {
        this.appliedId.set(saved.id);
        this.saved.reload();
        this.notify('backlog.savedFilters.saved', saved.name);
      });
  }

  private notify(key: string, name: string): void {
    this.notifications
      .open(this.transloco.translate(key, { name }), { appearance: 'positive' })
      .subscribe();
  }

  private failed(error: unknown, labelKey: string): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), {
        appearance: 'negative',
        label: this.transloco.translate(labelKey),
      })
      .subscribe();
  }
}
