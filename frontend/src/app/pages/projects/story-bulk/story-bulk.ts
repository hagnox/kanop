// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiLabel,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';
import { Observable, forkJoin, map } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { StoryApi } from '../../../core/backlog/story-api';
import { TagStore } from '../../../core/backlog/tag-store';
import { confirmAction } from '../../../core/confirm';
import { ProjectContext } from '../../../core/project/project-context';
import { Feature, Story, storyRequestOf } from '../../../model/backlog';
import { TagOption } from '../../../shared/tag-option/tag-option';

/**
 * Legacy multi-selection view: what can be done to every selected story at once. Each change is
 * the single-story call repeated, so the server rules apply to every story.
 */
@Component({
  imports: [
    FormsModule,
    TagOption,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataList,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiSelect,
  ],
  selector: 'kn-story-bulk',
  templateUrl: './story-bulk.html',
  styleUrl: './story-bulk.scss',
})
export class StoryBulk {
  private readonly api = inject(StoryApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly context = inject(ProjectContext);
  private readonly tags = inject(TagStore);

  readonly projectId = input.required<number>();
  readonly stories = input.required<Story[]>();
  readonly features = input<Feature[]>([]);
  readonly pkey = input('');
  readonly changed = output<void>();
  readonly cleared = output<void>();

  protected readonly busy = signal(false);
  protected readonly featureId = signal<number | null>(null);
  protected readonly tag = signal<string | null>(null);
  /** Bulk tagging only adds: archived tags are not offered. */
  protected readonly tagOptions = computed(() =>
    [...(this.tags.catalog(this.projectId())()?.values() ?? [])].filter((tag) => !tag.archived),
  );

  protected reloadTags(): void {
    this.tags.revalidate(this.projectId());
  }

  private readonly allowed = computed(() =>
    this.stories().map((story) => this.context.storyActions(story)),
  );
  protected readonly canEdit = computed(() => this.allowed().every((actions) => actions.edit));
  protected readonly canAccept = computed(() => this.allowed().every((actions) => actions.accept));
  protected readonly canDelete = computed(() => this.allowed().every((actions) => actions.delete));
  protected readonly featureIds = computed(() => this.features().map((feature) => feature.id));
  protected readonly featureLabel = (id: number): string =>
    this.features().find((feature) => feature.id === id)?.name ?? `#${id}`;

  protected accept(): void {
    this.apply((story) => this.api.accept(this.projectId(), story.id), 'backlog.bulk.accepted');
  }

  protected setFeature(): void {
    const featureId = this.featureId();
    this.apply(
      (story) =>
        this.api.update(this.projectId(), story.id, {
          ...storyRequestOf(story),
          featureId,
        }),
      'backlog.bulk.updated',
    );
  }

  protected addTag(): void {
    const tag = this.tag();
    if (!tag) {
      return;
    }
    this.apply((story) => {
      const tags = story.tags.some((item) => item.toLowerCase() === tag.toLowerCase())
        ? story.tags
        : [...story.tags, tag];
      return this.api.update(this.projectId(), story.id, {
        ...storyRequestOf(story),
        tags,
      });
    }, 'backlog.bulk.updated');
    this.tag.set(null);
  }

  protected remove(): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'backlog.bulk.deleteTitle',
      'backlog.bulk.deleteConfirm',
      { count: String(this.stories().length) },
      'common.delete',
      'primary-destructive',
    ).subscribe(() =>
      this.apply(
        (story) => this.api.delete(this.projectId(), story.id),
        'backlog.bulk.deleted',
        true,
      ),
    );
  }

  private apply(
    call: (story: Story) => Observable<unknown>,
    successKey: string,
    clear = false,
  ): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    const count = this.stories().length;
    forkJoin(this.stories().map((story) => call(story).pipe(map(() => true)))).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications
          .open(this.transloco.translate(successKey, { count }), {
            appearance: 'positive',
          })
          .subscribe();
        this.changed.emit();
        if (clear) {
          this.cleared.emit();
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.changed.emit();
        this.notifications
          .open(errorMessage(this.transloco, apiError(error)), {
            appearance: 'negative',
          })
          .subscribe();
      },
    });
  }
}
