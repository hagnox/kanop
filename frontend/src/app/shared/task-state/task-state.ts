// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint, TuiIcon } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import { Task, taskStateAppearance, taskStateIcon } from '../../model/task';

/** A task's state badge, after a lock when it is blocked: the state cell of task lists. */
@Component({
  imports: [TranslocoPipe, TuiBadge, TuiHint, TuiIcon],
  selector: 'kn-task-state',
  styleUrl: './task-state.scss',
  templateUrl: './task-state.html',
})
export class TaskStateBadge {
  readonly task = input.required<Pick<Task, 'state' | 'blocked'>>();
  /** Prefix of the lock's test id (`<testId>-blocked`). */
  readonly testId = input('');

  protected readonly appearance = computed(() => taskStateAppearance(this.task().state));
  protected readonly icon = computed(() => taskStateIcon(this.task().state));
}
