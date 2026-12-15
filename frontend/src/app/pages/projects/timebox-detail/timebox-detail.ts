// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, linkedSignal, model, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiTabs, TuiTextarea } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { escapeClosesPanel } from '../../../core/details/escape-closes-panel';
import { returnFocusOnClose } from '../../../core/details/return-focus';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { formatDate } from '../../../core/planning/format';
import { Attachments } from '../../../shared/attachments/attachments';
import { DetailsPanel } from '../../../shared/details-panel/details-panel';
import { ReleaseTags } from '../../../shared/release-tags/release-tags';
import { TabCount } from '../../../shared/tab-count/tab-count';
import { WorkflowBar, WorkflowStep } from '../../../shared/workflow-bar/workflow-bar';
import { Release, Sprint } from '../../../model/planning';

/** Actions a sprint or a release offers, the subset both share. */
export interface TimeboxActions {
  edit: boolean;
  delete: boolean;
  activate: boolean;
  close: boolean;
  reopen: boolean;
}

export type TimeboxAction = 'edit' | 'activate' | 'close' | 'reopen' | 'delete' | 'report';

export type Timebox = { kind: 'sprint'; sprint: Sprint } | { kind: 'release'; release: Release };

/** Same limit as the release dialog and the backend. */
export const RELEASE_VISION_MAX = 5000;

export const TIMEBOX_TABS = ['details', 'notes', 'attachments'] as const;
export type TimeboxTab = (typeof TIMEBOX_TABS)[number];

const STEPS: readonly WorkflowStep[] = (['WAIT', 'IN_PROGRESS', 'DONE'] as const).map((state) => ({
  state,
  labelKey: `planning.state.${state}`,
}));

/**
 * Legacy sprint and release details panel: state workflow, the next transition as main button,
 * Details and Notes tabs. Edits go through the existing dialogs, so the panel only emits actions
 * for the planning page to run; the release vision, shown in the Notes tab, is edited in place.
 */
@Component({
  imports: [
    Attachments,
    TabCount,
    FormsModule,
    LocalizedNumberPipe,
    DetailsPanel,
    ReleaseTags,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiForm,
    TuiHint,
    TuiLabel,
    TuiTabs,
    TuiTextarea,
    TuiTextfield,
    WorkflowBar,
  ],
  selector: 'kn-timebox-detail',
  templateUrl: './timebox-detail.html',
  styleUrl: './timebox-detail.scss',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class TimeboxDetail {
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly item = input.required<Timebox>();
  readonly actions = input.required<TimeboxActions>();
  readonly hasPrevious = input(false);
  readonly hasNext = input(false);
  /** Set for project members: the release details then list the Git tags linked to the release. */
  readonly tagsProjectId = input<number | null>(null);
  /** Route of the sprint's retrospective board, set while the retrospective app is active. */
  readonly retrospectiveLink = input<readonly (string | number)[] | null>(null);
  /** Project of the timebox; its attachments are listed once it is set. */
  readonly projectId = input<number | null>(null);
  /** The reader may add and delete attachments. */
  readonly canAttach = input(false);
  readonly tab = model<TimeboxTab>('details');
  readonly focus = model(false);
  readonly action = output<TimeboxAction>();
  readonly previous = output<void>();
  readonly next = output<void>();
  readonly closed = output<void>();
  /** The release vision (its notes) edited in the Notes tab. */
  readonly saveVision = output<string>();

  protected readonly steps = STEPS;
  protected readonly sprint = computed(() => {
    const item = this.item();
    return item.kind === 'sprint' ? item.sprint : null;
  });
  protected readonly release = computed(() => {
    const item = this.item();
    return item.kind === 'release' ? item.release : null;
  });
  protected readonly state = computed(
    () => this.sprint()?.state ?? this.release()?.state ?? 'WAIT',
  );
  protected readonly tabs = TIMEBOX_TABS;
  /** The timebox's count until the panel has read the list, then the panel's. */
  protected readonly attachmentTotal = linkedSignal(
    () => (this.sprint() ?? this.release())?.attachmentCount ?? 0,
  );
  protected readonly attachmentTarget = computed(() => {
    const item = this.item();
    return item.kind === 'sprint'
      ? { type: 'SPRINT' as const, id: item.sprint.id }
      : { type: 'RELEASE' as const, id: item.release.id };
  });
  protected readonly visionMax = RELEASE_VISION_MAX;
  /**
   * Follows the shown release, except while it holds unsaved text: a change of that release made
   * elsewhere (even to its counters) must not wipe the text being typed.
   */
  protected readonly visionDraft = linkedSignal<{ id: number | null; vision: string }, string>({
    source: () => ({ id: this.release()?.id ?? null, vision: this.release()?.vision ?? '' }),
    computation: (source, previous) =>
      previous?.source.id === source.id && previous.value !== previous.source.vision
        ? previous.value
        : source.vision,
  });
  protected readonly visionChanged = computed(
    () => this.visionDraft() !== (this.release()?.vision ?? ''),
  );
  protected readonly tabIndex = computed(() => Math.max(this.tabs.indexOf(this.tab()), 0));
  protected readonly testId = computed(() => `kn-${this.item().kind}-detail`);
  /** Legacy shortcut: the next transition of the timebox is the main button. */
  protected readonly primary = computed<TimeboxAction | null>(() => {
    const actions = this.actions();
    return actions.activate
      ? 'activate'
      : actions.close
        ? 'close'
        : actions.reopen
          ? 'reopen'
          : null;
  });

  constructor() {
    // Opened from its menu, whose option is gone by the time the panel closes.
    returnFocusOnClose(() => {
      const item = this.item();
      return [`kn-${item.kind}-${(item.kind === 'sprint' ? item.sprint : item.release).id}-menu`];
    });
  }

  protected onEscape(event: Event): void {
    if (escapeClosesPanel(event)) {
      this.closed.emit();
    }
  }

  protected selectTab(index: number): void {
    this.tab.set(this.tabs[index] ?? 'details');
  }

  protected date(iso: string): string {
    return formatDate(iso, this.lang());
  }

  protected tid(part: string): string {
    return `${this.testId()}-${part}`;
  }
}
