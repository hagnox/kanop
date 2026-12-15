// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { PluralKeyPipe } from '../../core/i18n/plural-key-pipe';
import { ownColor, ownTextColor } from '../../core/color/own-color';
import { LocalizedNumberPipe } from '../../core/i18n/localized-number-pipe';
import { Feature, Story, storyTypeIcon } from '../../model/backlog';
import { ClampHint } from '../clamp-hint/clamp-hint';
import { FeatureChip } from '../feature-chip/feature-chip';
import { NoteTags } from '../note-tags/note-tags';

/**
 * Hybrid story card: neutral card with the feature colour as its left band and chip, or filled with the
 * story's own colour like a feature note; type icon and id, effort, name, tags, counters and state.
 */
@Component({
  imports: [
    PluralKeyPipe,
    LocalizedNumberPipe,
    ClampHint,
    FeatureChip,
    NoteTags,
    TranslocoPipe,
    TuiBadge,
    TuiHint,
    TuiIcon,
  ],
  selector: 'kn-story-note',
  templateUrl: './story-note.html',
  styleUrl: './story-note.scss',
  host: {
    class: 'kn-card',
    '[class.kn-card-banded]': '!!feature()',
    '[style.--kn-card-band]': 'feature()?.color ?? null',
    '[class.kn-card-owned]': '!!own()',
    '[style.--kn-card-own]': 'own()',
    '[style.--kn-note-fg]': 'ownText()',
    '[class.selected]': 'selected()',
    '[class.chip-rows]': '!!feature() && story().tags.length > 0',
  },
})
export class StoryNote {
  readonly story = input.required<Story>();
  readonly feature = input<Feature | null>(null);
  readonly selected = input(false);
  /** A planning poker vote is open on the story. */
  readonly voting = input(false);
  /** Full key (`KAN-12`), shown instead of the number when given. */
  readonly key = input<string | null>(null);
  /** Prefix of the inner test ids (`kn-plan-story-12` → `kn-plan-story-12-name`). */
  readonly testIdPrefix = input<string | null>(null);

  protected readonly own = computed(() => ownColor(this.story().color));
  protected readonly ownText = computed(() => ownTextColor(this.own()));

  protected tid(part: string): string {
    const prefix = this.testIdPrefix();
    return prefix ? `${prefix}-${part}` : `kn-story-row-${part}`;
  }

  protected readonly typeIcon = computed(() => storyTypeIcon(this.story().type));
}
