// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiBadge } from '@taiga-ui/kit';
import { formatRange } from '../../core/planning/format';
import { Sprint, planningStateAppearance, planningStateIcon } from '../../model/planning';

/** A sprint in a select list: its label on the first line, its state and dates below. */
@Component({
  imports: [TranslocoPipe, TuiBadge],
  selector: 'kn-sprint-option',
  styleUrl: './sprint-option.scss',
  templateUrl: './sprint-option.html',
})
export class SprintOption {
  readonly sprint = input.required<Sprint>();
  readonly label = input.required<string>();

  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly appearance = computed(() => planningStateAppearance(this.sprint().state));
  protected readonly icon = computed(() => planningStateIcon(this.sprint().state));
  protected readonly range = computed(() =>
    formatRange(this.sprint().startDate, this.sprint().endDate, this.lang()),
  );
}
