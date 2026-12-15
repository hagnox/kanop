// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output } from '@angular/core';
import { TuiDataList, TuiHint } from '@taiga-ui/core';
import { SprintGroup } from '../../core/planning/sprint-groups';
import { Sprint } from '../../model/planning';
import { SprintOption } from '../sprint-option/sprint-option';

/**
 * Sprints grouped by release inside a `tui-data-list`: the story Sprint field, the task board
 * sprint picker and the planning note menu. Taiga draws a group label in `::before`, where no hint
 * can be attached; here the label is an element, cut with an ellipsis and hinted in full.
 */
@Component({
  imports: [SprintOption, TuiDataList, TuiHint],
  selector: 'kn-sprint-group-list',
  styleUrl: './sprint-group-list.scss',
  templateUrl: './sprint-group-list.html',
})
export class SprintGroupList {
  readonly groups = input.required<readonly SprintGroup[]>();
  readonly sprints = input.required<readonly Sprint[]>();
  readonly label = input.required<(sprint: Sprint) => string>();
  readonly testIdPrefix = input.required<string>();
  /** The sprint a menu shows now (checked, `aria-current`); a select marks its value itself. */
  readonly current = input<number | null>(null);
  /** Menus act on the click; a select reads the option value instead. */
  readonly picked = output<Sprint>();

  protected readonly byId = computed(
    () => new Map(this.sprints().map((sprint) => [sprint.id, sprint])),
  );
}
