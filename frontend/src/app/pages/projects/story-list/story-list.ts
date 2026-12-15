// SPDX-License-Identifier: AGPL-3.0-only
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton } from '@taiga-ui/core';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { featureLookup } from '../../../core/backlog/feature-lookup';
import { neighbourIndex } from '../../../core/backlog/rank';
import { DisplayMode, moveIcons } from '../../../core/layout/display-mode';
import { Feature, Story } from '../../../model/backlog';
import { DropList } from '../../../shared/drop-list/drop-list';
import { StoryNote } from '../../../shared/story-note/story-note';

/** Backlog windows listed by the story list; only SANDBOX and BACKLOG are ranked. */
export type StoryListView = 'SANDBOX' | 'BACKLOG' | 'DONE' | 'ALL';

/** Legacy multi-selection: Ctrl/Cmd click toggles a story, Shift click selects a range. */
export interface StorySelect {
  story: Story;
  mode: 'toggle' | 'range';
}

export interface StoryMove {
  story: Story;
  index: number;
  focus?: string[];
}

@Component({
  imports: [CdkDrag, CdkDropList, DropList, StoryNote, TranslocoPipe, TuiBlockStatus, TuiButton],
  selector: 'kn-story-list',
  templateUrl: './story-list.html',
})
export class StoryList {
  private readonly transloco = inject(TranslocoService);

  readonly stories = input.required<Story[]>();
  readonly features = input<Feature[]>([]);
  readonly pkey = input.required<string>();
  readonly bucket = input.required<StoryListView>();
  readonly mode = input<DisplayMode>('small');
  protected readonly moveIcons = computed(() => moveIcons(this.mode()));
  readonly canReorder = input(false);
  readonly canCreate = input(false);
  readonly firstStory = input(true);
  readonly selectedId = input<number | null>(null);
  readonly open = output<Story>();
  readonly move = output<StoryMove>();
  readonly create = output<void>();
  /** A click on a tag label of a note filters by that tag instead of opening the story. */
  readonly tag = output<string>();
  readonly select = output<StorySelect>();
  /** Stories of a multi-selection, highlighted like the open one. */
  readonly selectedIds = input<readonly number[]>([]);
  /** Stories with an open planning poker vote, marked on their note. */
  readonly votingIds = input<ReadonlySet<number>>(new Set());

  protected readonly announcement = signal('');
  protected readonly featureOf = featureLookup(this.features);

  // The tags sit inside the note button (nested buttons are invalid); the tag filter select offers
  // the same filter to keyboard users.
  protected onNoteClick(event: MouseEvent, story: Story): void {
    const tag = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-tag]')?.dataset[
      'tag'
    ];
    if (tag) {
      this.tag.emit(tag);
    } else if (event.ctrlKey || event.metaKey || event.shiftKey) {
      event.preventDefault();
      this.select.emit({ story, mode: event.shiftKey ? 'range' : 'toggle' });
    } else {
      this.open.emit(story);
    }
  }

  protected label(story: Story): string {
    return `${this.pkey()}-${story.uid}`;
  }

  protected neighbour(index: number, direction: -1 | 1): number | null {
    return neighbourIndex(index, direction, this.stories().length);
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.requestMove(event.previousIndex, event.currentIndex);
  }

  protected moveBy(from: number, direction: -1 | 1): void {
    const story = this.stories()[from];
    if (!story) {
      return;
    }
    const to = from + direction;
    const prefix = `kn-story-row-${story.uid}`;
    const last = this.stories().length - 1;
    const order: ('up' | 'down')[] =
      to <= 0 ? ['down', 'up'] : to >= last ? ['up', 'down'] : direction < 0 ? ['up'] : ['down'];
    this.requestMove(from, to, [...order.map((kind) => `${prefix}-${kind}`), `${prefix}-open`]);
  }

  protected requestMove(from: number, to: number, focus?: string[]): void {
    const story = this.stories()[from];
    if (!story || from === to) {
      return;
    }
    this.move.emit(focus ? { story, index: to, focus } : { story, index: to });
    this.announcement.set(
      this.transloco.translate('backlog.announce.moved', {
        id: this.label(story),
        position: to + 1,
        total: this.stories().length,
      }),
    );
  }
}
