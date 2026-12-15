// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
  linkedSignal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { Attachments } from '../../../shared/attachments/attachments';
import { DetailsTab } from '../../../shared/details-tab/details-tab';
import { TabCount } from '../../../shared/tab-count/tab-count';
import { TuiBadge, TuiButtonLoading, TuiSkeleton, TuiTabs } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { Observable, catchError, finalize, of } from 'rxjs';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import { StoryApi } from '../../../core/backlog/story-api';
import { confirmAction } from '../../../core/confirm';
import { closeWhenSettled } from '../../../core/details/close-when-settled';
import { escapeClosesPanel } from '../../../core/details/escape-closes-panel';
import { returnFocusOnClose } from '../../../core/details/return-focus';
import { followItem } from '../../../core/events/live-item';
import { ProjectContext } from '../../../core/project/project-context';
import { Feature, FEATURE_STATES, Story, storyStateAppearance } from '../../../model/backlog';
import { CommentThread } from '../../../shared/comment-thread/comment-thread';
import { DetailsPanel } from '../../../shared/details-panel/details-panel';
import { DocBacklinks } from '../../../shared/doc-backlinks/doc-backlinks';
import { ItemHistory } from '../../../shared/item-history/item-history';
import { RemoteChangeNotice } from '../../../shared/remote-change-notice/remote-change-notice';
import { WorkflowBar, WorkflowStep } from '../../../shared/workflow-bar/workflow-bar';
import {
  FeatureForm,
  featureFormGroup,
  featureFormValue,
  resetFeatureForm,
} from '../feature-form/feature-form';

/** Feature details tabs, in legacy order. */
export const FEATURE_TABS = [
  'details',
  'comments',
  'attachments',
  'stories',
  'history',
  'docs',
] as const;
export type FeatureTab = (typeof FEATURE_TABS)[number];

const FEATURE_STEPS: readonly WorkflowStep[] = FEATURE_STATES.map((state) => ({
  state,
  labelKey: `backlog.featureState.${state}`,
}));

@Component({
  imports: [
    Attachments,
    LocalizedNumberPipe,
    CommentThread,
    DetailsPanel,
    DetailsTab,
    DocBacklinks,
    FeatureForm,
    ItemHistory,
    RemoteChangeNotice,
    TranslocoPipe,
    TabCount,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiHint,
    TuiNotification,
    TuiSkeleton,
    TuiTabs,
    WorkflowBar,
  ],
  selector: 'kn-feature-detail',
  host: { '(keydown.escape)': 'onEscape($event)' },
  templateUrl: './feature-detail.html',
  styleUrl: './feature-detail.scss',
})
export class FeatureDetail {
  private readonly api = inject(FeatureApi);
  private readonly storyApi = inject(StoryApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);

  readonly projectId = input.required<number>();
  readonly featureId = input.required<number>();
  readonly tab = model<FeatureTab>('details');
  readonly focus = model(false);
  readonly hasPrevious = input(false);
  readonly hasNext = input(false);
  readonly previous = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();
  readonly changed = output<Feature>();
  readonly deleted = output<void>();

  protected readonly tabs = FEATURE_TABS;
  protected readonly steps = FEATURE_STEPS;
  protected readonly tabIndex = computed(() => FEATURE_TABS.indexOf(this.tab()));
  protected readonly commentTotal = signal(0);
  protected readonly docsTotal = signal(0);
  /** The feature's count until the panel has read the list, then the panel's. */
  protected readonly attachmentTotal = linkedSignal(() => this.feature()?.attachmentCount ?? 0);
  protected readonly placeholders = [1, 2, 3];

  protected readonly feature = signal<Feature | null>(null);
  protected readonly stories = signal<Story[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly requestClose = closeWhenSettled(
    computed(() => this.busy() || this.saving()),
    () => this.confirmDiscard(),
    () => this.closed.emit(),
  );
  protected readonly submitted = signal(false);
  protected readonly nameTaken = signal(false);
  protected readonly form = featureFormGroup(null);
  private readonly comments = viewChild(CommentThread);

  protected readonly editable = this.context.canManageFeatures;
  protected readonly live = followItem<Feature>({
    entity: 'feature',
    projectId: () => this.projectId(),
    id: () => this.featureId(),
    current: () => this.feature(),
    dirty: () => this.editable() && this.form.dirty,
    edited: featureFormValue,
    apply: (feature) => this.apply(feature),
    show: (feature) => this.feature.set(feature),
    read: (projectId, id) => this.api.get(projectId, id),
    label: (feature) => feature.name,
    removed: () => this.deleted.emit(),
  });
  protected readonly readOnlyKey = computed(() =>
    this.context.project()?.archived ? 'common.archivedReadOnly' : 'backlog.features.readOnly',
  );
  protected readonly pkey = computed(() => this.context.project()?.pkey ?? '');
  protected readonly storyAppearance = storyStateAppearance;

  constructor() {
    returnFocusOnClose();
    effect(() => {
      const id = this.featureId();
      untracked(() => this.load(id));
    });
    effect(() => {
      if (this.tab() === 'stories' && this.feature()) {
        untracked(() => this.loadStories());
      }
    });
  }

  protected selectTab(index: number): void {
    this.tab.set(FEATURE_TABS[index] ?? 'details');
  }

  protected onEscape(event: Event): void {
    if (escapeClosesPanel(event)) {
      this.requestClose();
    }
  }

  canClose(): boolean {
    return !(this.editable() && this.form.dirty) && !this.comments()?.dirty();
  }

  /** Emits once the user agrees to lose unsaved edits, or right away when there are none. */
  confirmDiscard(): Observable<boolean> {
    if (this.canClose()) {
      return of(true);
    }
    return confirmAction(
      this.dialogs,
      this.transloco,
      'common.discardTitle',
      'common.discardConfirm',
      undefined,
      'common.discard',
      'primary-destructive',
      'common.keepEditing',
    );
  }

  protected load(id = this.featureId()): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.failed.set(false);
    this.stories.set(null);
    this.api.get(this.projectId(), id).subscribe({
      next: (feature) => {
        this.apply(feature);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (apiError(error).code === 'FEATURE_NOT_FOUND') {
          this.notFound.set(true);
        } else {
          this.failed.set(true);
        }
      },
    });
  }

  private loadStories(): void {
    if (this.stories() !== null) {
      return;
    }
    this.storyApi
      .list(this.projectId(), { featureId: this.featureId() })
      .pipe(catchError(() => of([] as Story[])))
      .subscribe((stories) => this.stories.set(stories));
  }

  protected save(): void {
    const thread = this.comments();
    if (thread?.editDirty()) {
      thread.confirmDiscardEdit().subscribe(() => this.save());
      return;
    }
    this.submitted.set(true);
    const feature = this.feature();
    if (!feature || !this.editable() || this.form.invalid || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api.update(this.projectId(), feature.id, this.form.getRawValue()).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.apply(saved);
        this.changed.emit(saved);
        this.success('backlog.features.saved');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (apiError(error).code === 'FEATURE_NAME_TAKEN') {
          this.nameTaken.set(true);
          return;
        }
        this.fail(error);
      },
    });
  }

  protected toggleDone(): void {
    const feature = this.feature();
    if (!feature) {
      return;
    }
    const call =
      feature.state === 'DONE'
        ? this.api.reopen(this.projectId(), feature.id)
        : this.api.done(this.projectId(), feature.id);
    this.busy.set(true);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (saved) => {
        this.apply(saved);
        this.changed.emit(saved);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected remove(): void {
    const feature = this.feature();
    if (!feature) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'backlog.features.confirmTitle',
      'backlog.features.deleteConfirm',
      { name: feature.name },
      'common.delete',
      'primary-destructive',
    ).subscribe(() => {
      this.busy.set(true);
      this.api
        .delete(this.projectId(), feature.id)
        .pipe(finalize(() => this.busy.set(false)))
        .subscribe({
          next: () => {
            this.success('backlog.features.deleted');
            this.deleted.emit();
          },
          error: (error: unknown) => this.fail(error),
        });
    });
  }

  private apply(feature: Feature): void {
    this.live.settle();
    this.feature.set(feature);
    resetFeatureForm(this.form, feature);
    this.submitted.set(false);
    this.nameTaken.set(false);
  }

  private success(key: string): void {
    this.notifications.open(this.transloco.translate(key), { appearance: 'positive' }).subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
