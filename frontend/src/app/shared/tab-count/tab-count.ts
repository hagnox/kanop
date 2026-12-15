// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiBadge } from '@taiga-ui/kit';
import { PluralKeyPipe } from '../../core/i18n/plural-key-pipe';

/** What a counted details tab lists, by tab id (`details.tabs.*`). */
const UNITS: Readonly<Record<string, string>> = {
  comments: 'comments',
  attachments: 'files',
  tests: 'tests',
  tasks: 'tasks',
  docs: 'pages',
  stories: 'stories',
};

/**
 * The number of items behind a details tab: a badge for the eye, and words for screen readers,
 * which would otherwise read a bare number after the tab name.
 */
@Component({
  imports: [PluralKeyPipe, TranslocoPipe, TuiBadge],
  selector: 'kn-tab-count',
  styleUrl: './tab-count.scss',
  templateUrl: './tab-count.html',
})
export class TabCount {
  readonly count = input.required<number>();
  /** The details tab id: `comments`, `attachments`, `tests`, `tasks`, `docs` or `stories`. */
  readonly tab = input.required<string>();

  protected readonly base = computed(() => `details.counts.${UNITS[this.tab()] ?? this.tab()}`);
}
