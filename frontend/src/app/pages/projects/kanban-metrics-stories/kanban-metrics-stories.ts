// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiHint, TuiLink } from '@taiga-ui/core';
import { BacklogLink, backlogLink } from '../../../core/backlog/backlog-link';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { KanbanMetricsStory } from '../../../model/report';

/** The stories finished in the range of the Kanban metrics, each linked to its details in the backlog. */
@Component({
  imports: [
    DateTimePipe,
    LocalizedNumberPipe,
    PluralKeyPipe,
    RouterLink,
    TranslocoPipe,
    TuiHint,
    TuiLink,
    TuiTable,
  ],
  selector: 'kn-kanban-metrics-stories',
  styleUrl: './kanban-metrics-stories.scss',
  templateUrl: './kanban-metrics-stories.html',
})
export class KanbanMetricsStories {
  readonly stories = input.required<readonly KanbanMetricsStory[]>();
  readonly pkey = input.required<string>();

  protected readonly columns = ['story', 'inProgressAt', 'doneAt', 'cycleTime'];

  protected link(story: KanbanMetricsStory): BacklogLink {
    return backlogLink(this.pkey(), { story: story.storyId });
  }
}
