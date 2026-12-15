// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';
import { LocalizedNumberPipe } from '../../core/i18n/localized-number-pipe';
import { readableTextColor } from '../../core/color/note-color';
import { Feature } from '../../model/backlog';
import { ClampHint } from '../clamp-hint/clamp-hint';
import { NoteTags } from '../note-tags/note-tags';

/** Legacy feature sticky note: feature color, uid in the corner, story count, progress and state. */
@Component({
  imports: [LocalizedNumberPipe, ClampHint, NoteTags, TranslocoPipe, TuiHint],
  selector: 'kn-feature-note',
  templateUrl: './feature-note.html',
  styleUrl: './feature-note.scss',
  host: {
    class: 'kn-note',
    '[style.--kn-note-bg]': 'feature().color',
    '[style.--kn-note-fg]': 'foreground()',
    '[class.selected]': 'selected()',
    '[class.kn-note-long-uid]': 'feature().uid >= 1000',
  },
})
export class FeatureNote {
  readonly feature = input.required<Feature>();
  readonly selected = input(false);

  protected readonly foreground = computed(() => readableTextColor(this.feature().color));
  protected readonly progress = computed(() => {
    const { storyCount, doneStoryCount } = this.feature();
    return storyCount === 0 ? 0 : Math.round((doneStoryCount / storyCount) * 100);
  });
}
