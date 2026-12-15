// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiNotification,
  TuiNotificationService,
} from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { apiError, errorMessage } from '../../../core/api-error';
import { FeatureApi } from '../../../core/backlog/feature-api';
import {
  FEATURE_FILTERS,
  FEATURE_SORTS,
  FeatureFilter,
  FeatureSort,
  canRankFeatures,
  countFeatures,
  filterFeatures,
  sortFeatures,
} from '../../../core/backlog/feature-view';
import { moveItem, rankOfIndex } from '../../../core/backlog/rank';
import { FEATURE_PARAM, linkDetail } from '../../../core/details/detail-link';
import { neighbourOf } from '../../../core/details/neighbour';
import { discardGuardOptions } from '../../../core/discard-guard';
import { liveFeed } from '../../../core/events/live-feed';
import { applyChange, byRank } from '../../../core/events/live-order';
import { DisplayMode, storedDisplayMode } from '../../../core/layout/display-mode';
import { ProjectContext } from '../../../core/project/project-context';
import { Feature } from '../../../model/backlog';
import { KanopEvent } from '../../../model/event';
import { DisplayModeSwitch } from '../../../shared/display-mode-switch/display-mode-switch';
import { ToolbarMenu, ToolbarMenuOption } from '../../../shared/toolbar-menu/toolbar-menu';
import { DetailsDrawer } from '../../../shared/details-drawer/details-drawer';
import { RevealSelected } from '../../../shared/reveal-selected/reveal-selected';
import { FEATURE_TABS, FeatureDetail, FeatureTab } from '../feature-detail/feature-detail';
import { FeatureDialog, FeatureDialogData } from '../feature-dialog/feature-dialog';
import { FeatureList, FeatureMove } from '../feature-list/feature-list';
import { PageHeader } from '../../../shared/page-header/page-header';
import { PageToolbar } from '../../../shared/page-header/page-toolbar';

const FEATURE_MODES: readonly DisplayMode[] = ['list', 'grid'];

/** Legacy Features window: feature notes ranked by priority, details on the right. */
@Component({
  imports: [
    PageHeader,
    PageToolbar,
    DisplayModeSwitch,
    FeatureDetail,
    FeatureList,
    DetailsDrawer,
    RevealSelected,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    ToolbarMenu,
    TuiNotification,
    TuiSkeleton,
  ],
  selector: 'kn-project-features',
  templateUrl: './project-features.html',
  styleUrl: './project-features.scss',
})
export class ProjectFeatures {
  private readonly api = inject(FeatureApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly context = inject(ProjectContext);

  protected readonly features = signal<Feature[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly detailTab = signal<FeatureTab>('details');
  protected readonly detailFocus = signal(false);
  protected readonly placeholders = [1, 2, 3];
  protected readonly modes = FEATURE_MODES;
  protected readonly mode = storedDisplayMode('features', FEATURE_MODES, 'grid');
  private readonly detail = viewChild(FeatureDetail);
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly sort = signal<FeatureSort>('rank');
  protected readonly reverse = signal(false);
  protected readonly stateFilter = signal<FeatureFilter>('ALL');
  protected readonly sortOptions = computed<ToolbarMenuOption<FeatureSort>[]>(() => {
    this.translation();
    return FEATURE_SORTS.map((value) => ({
      value,
      label: this.transloco.translate(`backlog.features.sort.${value}`),
    }));
  });
  protected readonly filterOptions = computed<ToolbarMenuOption<FeatureFilter>[]>(() => {
    this.translation();
    return FEATURE_FILTERS.map((value) => ({
      value,
      label: this.transloco.translate(
        value === 'ALL' ? 'backlog.features.filterAll' : `backlog.featureState.${value}`,
      ),
      count: countFeatures(this.features(), value),
    }));
  });
  /** What the window shows: the filtered features in the chosen order. */
  protected readonly shown = computed(() =>
    sortFeatures(filterFeatures(this.features(), this.stateFilter()), this.sort(), this.reverse()),
  );
  /** Rank moves only from the real rank order, as in legacy. */
  protected readonly canRank = computed(
    () => this.canManage() && canRankFeatures(this.sort(), this.reverse(), this.stateFilter()),
  );

  protected readonly projectId = computed(() => this.context.project()?.id ?? null);
  /** Changes of others; the list's reads and the drags hold them (see `liveFeed`). */
  private readonly live = liveFeed({
    projectId: this.projectId,
    apply: (event) => this.receive(event),
    reset: () => this.refresh(),
  });
  private readonly readList = this.live.latest();
  private readonly writeRank = this.live.latestWrite(this.readList, () => this.refresh());
  protected readonly archived = computed(() => this.context.project()?.archived ?? false);
  protected readonly canManage = this.context.canManageFeatures;
  protected readonly listMode = computed(() => (this.mode() === 'list' ? 'list' : 'grid'));

  constructor() {
    linkDetail(FEATURE_PARAM, {
      notFound: 'FEATURE_NOT_FOUND',
      tabs: FEATURE_TABS,
      tab: this.detailTab,
    }).bind(this.selectedId);
    effect(() => {
      const id = this.projectId();
      if (id !== null) {
        untracked(() => this.load(id, true));
      }
    });
  }

  /** Features changed elsewhere, story counts included (a story change refreshes its feature). */
  private receive(event: KanopEvent): void {
    if (event.entity !== 'feature') {
      return;
    }
    this.features.update((features) => applyChange(features, event, { order: byRank }));
  }

  protected toggleReverse(): void {
    this.reverse.update((reverse) => !reverse);
  }

  protected retry(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, true);
    }
  }

  protected openFeature(feature: Feature): void {
    if (this.selectedId() === feature.id) {
      return;
    }
    const detail = this.detail();
    const apply = () => this.selectedId.set(feature.id);
    if (detail) {
      detail.confirmDiscard().subscribe(apply);
    } else {
      apply();
    }
  }

  protected neighbour(step: -1 | 1): Feature | null {
    return neighbourOf([this.shown()], this.selectedId(), step);
  }

  protected openNeighbour(step: -1 | 1): void {
    const feature = this.neighbour(step);
    if (feature) {
      this.openFeature(feature);
    }
  }

  protected closeFeature(): void {
    this.selectedId.set(null);
    this.detailFocus.set(false);
  }

  protected onChanged(saved: Feature): void {
    this.features.update((all) => all.map((item) => (item.id === saved.id ? saved : item)));
  }

  protected onDeleted(): void {
    this.closeFeature();
    this.refresh();
  }

  protected createFeature(): void {
    const id = this.projectId();
    if (id === null) {
      return;
    }
    this.dialogs
      .open<Feature>(new PolymorpheusComponent(FeatureDialog), {
        ...discardGuardOptions(this.dialogs, this.transloco),
        label: this.transloco.translate('backlog.features.createTitle'),
        size: 'm',
        data: { projectId: id } satisfies FeatureDialogData,
      })
      .subscribe(() => {
        this.refresh();
        this.notify('backlog.features.saved');
      });
  }

  protected moveFeature(move: FeatureMove): void {
    const id = this.projectId();
    const from = this.features().findIndex((feature) => feature.id === move.feature.id);
    if (id === null || from < 0) {
      return;
    }
    this.features.set(moveItem(this.features(), from, move.index));
    const ranked = this.api.rank(id, move.feature.id, rankOfIndex(move.index));
    this.writeRank(ranked, (ordered) => this.features.set(ordered)).subscribe({
      next: (ordered) => {
        this.notify('backlog.announce.featureMoved', {
          name: move.feature.name,
          position: move.index + 1,
          total: ordered.length,
        });
      },
      error: (error: unknown) => {
        this.fail(error);
        this.refresh();
      },
    });
  }

  private refresh(): void {
    const id = this.projectId();
    if (id !== null) {
      this.load(id, false);
    }
  }

  private load(projectId: number, initial: boolean): void {
    if (initial) {
      this.loading.set(true);
    }
    this.failed.set(false);
    this.readList(this.api.list(projectId)).subscribe({
      next: (features) => {
        this.features.set(features);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  private notify(key: string, params?: Record<string, string | number>): void {
    this.notifications
      .open(this.transloco.translate(key, params), { appearance: 'positive' })
      .subscribe();
  }

  private fail(error: unknown): void {
    this.notifications
      .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
      .subscribe();
  }
}
