// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output, signal, viewChildren } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiHintHover,
  TuiIcon,
} from '@taiga-ui/core';
import { TuiBadge, TuiProgress } from '@taiga-ui/kit';
import { STORY_MENU_ITEMS, StoryMenuAction } from '../../../../core/backlog/story-actions';
import { LocalizedNumberPipe } from '../../../../core/i18n/localized-number-pipe';
import {
  Story,
  storyStateAppearance,
  storyStateIcon,
  testStateIcon,
} from '../../../../model/backlog';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { NoteTags } from '../../../../shared/note-tags/note-tags';
import { StoryTab } from '../../story-detail/story-detail';

/** Story menu entries that apply to a story of a sprint. */
export type BoardStoryAction = Extract<
  StoryMenuAction,
  'done' | 'undone' | 'shiftToNext' | 'copy' | 'copyPermalink' | 'unplan'
>;

interface LaneCounter {
  tab: Extract<StoryTab, 'docs' | 'comments' | 'tests' | 'tasks'>;
  icon: string;
  count: number;
}

/**
 * Header of a story swimlane on the task board (legacy story note of the board): effort, test
 * state, counters opening the details on their tab, task progress and the story menu.
 */
@Component({
  imports: [
    ClampHint,
    LocalizedNumberPipe,
    NoteTags,
    TranslocoPipe,
    TuiBadge,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiProgress,
  ],
  selector: 'kn-board-story-lane',
  styleUrl: './board-story-lane.scss',
  templateUrl: './board-story-lane.html',
  host: { class: 'kn-board-story-lane' },
})
export class BoardStoryLane {
  readonly story = input.required<Story>();
  /** Project key and number (`KAN-12`). */
  readonly label = input.required<string>();
  /** Story menu entries the user may run, in legacy order (see `storyMenu`). */
  readonly actions = input<readonly BoardStoryAction[]>([]);
  readonly opened = output<StoryTab>();
  readonly action = output<BoardStoryAction>();

  protected readonly menuItems = STORY_MENU_ITEMS;
  private readonly hints = viewChildren(TuiHintHover);
  protected readonly keyDigits = computed(() => String(this.story().uid).length);
  protected readonly menuOpen = signal(false);
  protected readonly appearance = computed(() => storyStateAppearance(this.story().state));
  protected readonly stateIcon = computed(() => storyStateIcon(this.story().state));
  /** Legacy shows the test state once the story is under way and has tests. */
  protected readonly testIcon = computed(() => {
    const story = this.story();
    const started = story.state === 'IN_PROGRESS' || story.state === 'DONE';
    return started && story.acceptanceTestCount > 0 ? testStateIcon(story.testState) : null;
  });
  protected readonly counters = computed<LaneCounter[]>(() => {
    const story = this.story();
    return [
      { tab: 'docs', icon: '@tui.book-open', count: story.docCount },
      { tab: 'comments', icon: '@tui.message-square', count: story.commentCount },
      { tab: 'tests', icon: '@tui.square-check', count: story.acceptanceTestCount },
      { tab: 'tasks', icon: '@tui.list', count: story.taskCount },
    ];
  });
  /** Legacy shows the done/total bar only while the story is in progress. */
  protected readonly progress = computed(() => {
    const story = this.story();
    return story.state === 'IN_PROGRESS' && story.taskCount > 0
      ? { done: story.doneTaskCount, total: story.taskCount }
      : null;
  });
  protected readonly shortcuts = computed(() =>
    this.actions().filter((action) => action === 'done' || action === 'undone'),
  );

  protected open(tab: StoryTab): void {
    this.menuOpen.set(false);
    // The details panel narrows the board and the lane folds onto two lines: the counter moves
    // away from under the pointer without a mouseleave, so its hint would stay over the board.
    for (const hint of this.hints()) {
      hint.close();
    }
    this.opened.emit(tab);
  }

  protected run(action: BoardStoryAction): void {
    this.menuOpen.set(false);
    this.action.emit(action);
  }
}
