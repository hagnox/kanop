// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiScrollbar,
  tuiScrollbarOptionsProvider,
} from '@taiga-ui/core';
import { featureLookup } from '../../../core/backlog/feature-lookup';
import { DisplayMode } from '../../../core/layout/display-mode';
import { Feature, Story } from '../../../model/backlog';
import { DropList } from '../../../shared/drop-list/drop-list';
import { StoryNote } from '../../../shared/story-note/story-note';
import { Release, Sprint } from '../../../model/planning';
import { neighbourIndex } from '../../../core/backlog/rank';
import { STORY_MENU_ITEMS, StoryMenuAction, storyMenu } from '../../../core/backlog/story-actions';
import { groupSprintsByRelease } from '../../../core/planning/sprint-groups';
import { SprintGroupList } from '../../../shared/sprint-group-list/sprint-group-list';
import { PlanTarget, canDropStory, storyPlanActions } from '../../../core/planning/planning-rules';

export interface StoryDrop {
  story: Story;
  from: PlanTarget;
  to: PlanTarget;
  index: number;
  keyboard?: boolean;
}

/** Story menu entries a planning note can run; the others need the details panel. */
type NoteMenuAction = Extract<
  StoryMenuAction,
  'done' | 'undone' | 'shiftToNext' | 'plan' | 'unplan'
>;

/** Test id suffixes of the note menu entries (`kn-plan-story-<uid>-<suffix>`). */
const MENU_TEST_IDS: Record<Exclude<NoteMenuAction, 'plan'>, string> = {
  done: 'done',
  undone: 'undone',
  shiftToNext: 'shift',
  unplan: 'unplan',
};

/** Pixels per frame of the drag auto-scroll: the CDK default (2) crawls across sprint columns. */
export const PLAN_AUTO_SCROLL_STEP = 6;

export interface StoryPlanRequest {
  story: Story;
  sprint: Sprint;
}

@Component({
  imports: [
    CdkDrag,
    CdkDropList,
    CdkScrollable,
    DropList,
    SprintGroupList,
    StoryNote,
    TranslocoPipe,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiScrollbar,
  ],
  // The column scrolls its notes, not the page: a thin bar shown only while the pointer is over it.
  providers: [tuiScrollbarOptionsProvider({ mode: 'hover' })],
  selector: 'kn-plan-story-list',
  styleUrl: './plan-story-list.scss',
  templateUrl: './plan-story-list.html',
})
export class PlanStoryList {
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly stories = input.required<Story[]>();
  readonly pkey = input.required<string>();
  readonly sprint = input<Sprint | null>(null);
  readonly targets = input<Sprint[]>([]);
  /** Names of the targets' releases, which group the "Plan" entries as in the story Sprint field. */
  readonly releases = input<Pick<Release, 'id' | 'name'>[]>([]);
  readonly canPlan = input(false);
  readonly testId = input.required<string>();
  readonly emptyKey = input.required<string>();
  readonly labelKey = input.required<string>();
  readonly selectedId = input<number | null>(null);
  readonly features = input<Feature[]>([]);
  readonly mode = input<DisplayMode>('small');
  /** Stories with an open planning poker vote, marked on their note. */
  readonly votingIds = input<ReadonlySet<number>>(new Set());
  /** Stories drawn as empty notes of the same size (a sprint column far from the page). */
  readonly deferred = input(false);
  readonly open = output<Story>();
  readonly dropped = output<StoryDrop>();
  readonly plan = output<StoryPlanRequest>();
  readonly unplan = output<Story>();
  readonly done = output<Story>();
  readonly undone = output<Story>();
  readonly shift = output<Story>();

  protected readonly autoScrollStep = PLAN_AUTO_SCROLL_STEP;
  protected readonly menuItems = STORY_MENU_ITEMS;
  protected readonly menuTestIds = MENU_TEST_IDS;

  protected readonly target = computed<PlanTarget>(() => {
    const sprint = this.sprint();
    return sprint ? { kind: 'sprint', sprint } : { kind: 'backlog' };
  });
  protected readonly openMenu = signal<number | null>(null);
  protected readonly featureOf = featureLookup(this.features);

  protected readonly enterPredicate = (
    drag: CdkDrag<Story>,
    drop: CdkDropList<PlanTarget>,
  ): boolean =>
    canDropStory(
      drag.data,
      (drag.dropContainer as CdkDropList<PlanTarget>).data,
      drop.data,
      this.canPlan(),
    );

  protected setMenu(id: number, open: boolean): void {
    this.openMenu.update((current) => (open ? id : current === id ? null : current));
  }

  protected label(story: Story): string {
    return `${this.pkey()}-${story.uid}`;
  }

  protected actions(story: Story) {
    return storyPlanActions(story, this.sprint(), this.canPlan());
  }

  protected draggable(story: Story): boolean {
    const actions = this.actions(story);
    return actions.plan || actions.unplan || actions.rank;
  }

  protected hasMenu(story: Story): boolean {
    return this.menuEntries(story).length > 0 || this.actions(story).rank;
  }

  protected readonly otherTargets = computed(() => {
    const current = this.sprint();
    return this.targets().filter((sprint) => sprint.state !== 'DONE' && sprint.id !== current?.id);
  });
  protected readonly targetGroups = computed(() =>
    groupSprintsByRelease(this.otherTargets(), this.releases()),
  );
  protected readonly sprintTitle = computed(() => {
    const lang = this.lang();
    return (sprint: Sprint) =>
      this.transloco.translate('planning.sprints.title', { index: sprint.index }, lang);
  });

  /** The story menu of the details panel, limited to what a note can run, shortcut included. */
  protected menuEntries(story: Story): NoteMenuAction[] {
    const actions = this.actions(story);
    const available: [NoteMenuAction, boolean][] = [
      ['done', actions.done],
      ['undone', actions.undone],
      ['shiftToNext', actions.unplan],
      ['plan', actions.plan && this.otherTargets().length > 0],
      ['unplan', actions.unplan],
    ];
    const { primary, menu } = storyMenu(
      new Set(available.filter(([, allowed]) => allowed).map(([action]) => action)),
    );
    return (primary ? [primary, ...menu] : menu) as NoteMenuAction[];
  }

  protected runAction(story: Story, action: NoteMenuAction): void {
    switch (action) {
      case 'done':
        return this.done.emit(story);
      case 'undone':
        return this.undone.emit(story);
      case 'shiftToNext':
        return this.shift.emit(story);
      case 'unplan':
        return this.unplan.emit(story);
    }
  }

  protected neighbour(index: number, direction: -1 | 1): number | null {
    return neighbourIndex(index, direction, this.stories().length);
  }

  protected canMove(story: Story, index: number, direction: -1 | 1): boolean {
    const target = this.neighbour(index, direction);
    if (target === null || !this.actions(story).rank) {
      return false;
    }
    return this.actions(this.stories()[target]).rank;
  }

  protected onDrop(event: CdkDragDrop<PlanTarget, PlanTarget, Story>): void {
    this.dropped.emit({
      story: event.item.data,
      from: event.previousContainer.data,
      to: event.container.data,
      index: event.currentIndex,
    });
  }

  protected move(story: Story, index: number, direction: -1 | 1): void {
    const to = this.neighbour(index, direction);
    if (to === null) {
      return;
    }
    this.dropped.emit({ story, from: this.target(), to: this.target(), index: to, keyboard: true });
  }

  protected requestPlan(story: Story, sprint: Sprint): void {
    this.plan.emit({ story, sprint });
  }
}
