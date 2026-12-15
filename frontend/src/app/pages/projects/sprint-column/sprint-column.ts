// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDataList, TuiDropdown, TuiHint, TuiLink } from '@taiga-ui/core';
import { TuiBadge, TuiProgress } from '@taiga-ui/kit';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { DisplayMode } from '../../../core/layout/display-mode';
import { Feature, Story } from '../../../model/backlog';
import {
  Release,
  Sprint,
  planningStateAppearance,
  planningStateIcon,
} from '../../../model/planning';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { formatRange } from '../../../core/planning/format';
import {
  SprintActions,
  planningProgress,
  sprintCountdown,
  sprintShortcut,
} from '../../../core/planning/planning-rules';
import { PlanStoryList, StoryDrop, StoryPlanRequest } from '../plan-story-list/plan-story-list';
import { sprintPrintLink } from '../../../core/print/print-links';

@Component({
  imports: [
    LocalizedNumberPipe,
    PlanStoryList,
    PluralKeyPipe,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiLink,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiProgress,
  ],
  selector: 'kn-sprint-column',
  styleUrl: './sprint-column.scss',
  templateUrl: './sprint-column.html',
})
export class SprintColumn {
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly sprint = input.required<Sprint>();
  readonly stories = input.required<Story[]>();
  readonly actions = input.required<SprintActions>();
  readonly pkey = input.required<string>();
  readonly targets = input<Sprint[]>([]);
  readonly releases = input<Pick<Release, 'id' | 'name'>[]>([]);
  readonly canPlan = input(false);
  readonly selectedId = input<number | null>(null);
  readonly features = input<Feature[]>([]);
  readonly mode = input<DisplayMode>('small');
  /** Stories with an open planning poker vote, marked on their note. */
  readonly votingIds = input<ReadonlySet<number>>(new Set());
  readonly deferred = input(false);
  readonly edit = output<Sprint>();
  /** Opens the sprint in the details panel. */
  readonly details = output<Sprint>();
  readonly remove = output<Sprint>();
  readonly activate = output<Sprint>();
  readonly close = output<Sprint>();
  readonly reopen = output<Sprint>();
  readonly burndown = output<Sprint>();
  readonly generateNotes = output<Sprint>();
  readonly planStories = output<Sprint>();
  readonly autoPlan = output<Sprint>();
  readonly unplanAll = output<Sprint>();
  readonly open = output<Story>();
  readonly dropped = output<StoryDrop>();
  readonly plan = output<StoryPlanRequest>();
  readonly unplan = output<Story>();
  readonly done = output<Story>();
  readonly undone = output<Story>();
  readonly shift = output<Story>();

  /** The task board on this sprint, a link so that it can open in a new tab. */
  protected readonly boardLink = computed(() => ['/projects', this.pkey(), 'board']);
  protected readonly boardQuery = computed(() => ({ sprint: this.sprint().ref }));
  protected readonly printLink = computed(() => sprintPrintLink(this.pkey(), this.sprint().ref));

  protected readonly menuOpen = signal(false);
  protected readonly appearance = planningStateAppearance;
  protected readonly icon = planningStateIcon;
  protected readonly range = computed(() => {
    const { startDate, endDate } = this.sprint();
    return formatRange(startDate, endDate, this.lang());
  });
  protected readonly progress = computed(() => {
    const { plannedEffort, capacity } = this.sprint();
    return planningProgress(plannedEffort, capacity);
  });
  protected readonly showCapacity = computed(() => {
    const { state, capacity } = this.sprint();
    return state !== 'WAIT' && (capacity ?? 0) > 0;
  });
  protected readonly emptyKey = computed(() => {
    if (this.sprint().state === 'DONE') {
      return 'planning.sprints.emptyDone';
    }
    return this.canPlan() ? 'planning.sprints.empty' : 'planning.sprints.emptyReadOnly';
  });
  protected readonly countdown = computed(() =>
    sprintCountdown(this.sprint().startDate, this.sprint().endDate),
  );
  protected readonly hasBurndown = computed(() => this.sprint().state !== 'WAIT');
  protected readonly canPlanStories = computed(
    () => this.canPlan() && this.sprint().state !== 'DONE',
  );
  /** Legacy: the first menu item is also a button next to the menu. */
  protected readonly shortcut = computed(() =>
    sprintShortcut(this.sprint(), this.actions(), this.canPlanStories()),
  );
}
