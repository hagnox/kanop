// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ClampHint } from '../../../../shared/clamp-hint/clamp-hint';
import { referenceOf } from '../../../../core/scm/reference';
import { Story } from '../../../../model/backlog';
import { Task } from '../../../../model/task';
import { userName } from '../../../../model/user';

/** One task on paper: key, name, state, description, parent story (or type), responsible, remaining time. */
@Component({
  imports: [ClampHint, TranslocoPipe],
  selector: 'kn-print-task-card',
  styleUrl: './print-task-card.scss',
  templateUrl: './print-task-card.html',
})
export class PrintTaskCard {
  readonly task = input.required<Task>();
  readonly pkey = input.required<string>();
  readonly story = input<Story | null>(null);

  protected readonly key = computed(() => referenceOf(null, this.pkey(), 'TASK', this.task().uid));
  protected readonly responsible = computed(() => {
    const user = this.task().responsible;
    return user === null ? null : userName(user);
  });
}
