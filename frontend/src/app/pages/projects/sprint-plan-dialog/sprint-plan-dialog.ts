// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, TuiCheckbox, type TuiDialogContext } from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';
import { guardDiscard } from '../../../core/discard-guard';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { Story } from '../../../model/backlog';
import { Sprint } from '../../../model/planning';

export interface SprintPlanData {
  sprint: Sprint;
  /** Estimated stories waiting in the backlog, in backlog order. */
  stories: Story[];
  pkey: string;
}

/** Legacy "Plan stories" of a sprint: pick estimated backlog stories to put in it. */
@Component({
  // tuiCheckbox needs a form control: without one Taiga renders it disabled and read only.
  imports: [FormsModule, LocalizedNumberPipe, TranslocoPipe, TuiAutoFocus, TuiButton, TuiCheckbox],
  selector: 'kn-sprint-plan-dialog',
  styleUrl: './sprint-plan-dialog.scss',
  templateUrl: './sprint-plan-dialog.html',
})
export class SprintPlanDialog {
  private readonly context = injectContext<TuiDialogContext<Story[], SprintPlanData>>();
  protected readonly data = this.context.data;
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly points = computed(() =>
    this.data.stories
      .filter((story) => this.selected().has(story.id))
      .reduce((sum, story) => sum + (story.effort ?? 0), 0),
  );
  protected readonly count = computed(() => this.selected().size);
  protected readonly allSelected = computed(
    () => this.data.stories.length > 0 && this.count() === this.data.stories.length,
  );

  constructor() {
    guardDiscard(this.context, () => this.count() > 0);
  }

  protected toggle(story: Story, checked: boolean): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(story.id);
      } else {
        next.delete(story.id);
      }
      return next;
    });
  }

  protected toggleAll(checked: boolean): void {
    this.selected.set(checked ? new Set(this.data.stories.map((story) => story.id)) : new Set());
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.count() > 0) {
      this.context.completeWith(this.data.stories.filter((story) => this.selected().has(story.id)));
    }
  }
}
