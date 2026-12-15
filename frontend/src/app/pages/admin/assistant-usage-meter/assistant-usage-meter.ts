// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiProgress } from '@taiga-ui/kit';
import { formatDateTime } from '../../../core/i18n/date-time';
import { AssistantUsage, AssistantUsagePeriod, AssistantUsageUnit } from '../../../model/assistant';

/** Share of the cap from which the meter turns to warning. */
const WARNING_SHARE = 0.8;

/** Usage of the current period against the saved cap, and when the count starts again. */
@Component({
  imports: [TranslocoPipe, TuiProgress],
  selector: 'kn-assistant-usage-meter',
  styleUrl: './assistant-usage-meter.scss',
  templateUrl: './assistant-usage-meter.html',
})
export class AssistantUsageMeter {
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  private readonly translations = toSignal(this.transloco.selectTranslation());

  readonly usage = input.required<AssistantUsage>();
  readonly cap = input.required<number | null>();
  readonly unit = input.required<AssistantUsageUnit>();
  readonly period = input.required<AssistantUsagePeriod>();

  protected readonly level = computed<'normal' | 'warning' | 'negative'>(() => {
    const cap = this.cap();
    if (!cap) {
      return 'normal';
    }
    const share = this.usage().used / cap;
    if (share >= 1) {
      return 'negative';
    }
    return share >= WARNING_SHARE ? 'warning' : 'normal';
  });

  protected readonly params = computed(() => {
    this.translations();
    const format = new Intl.NumberFormat(this.lang());
    const cap = this.cap();
    return {
      used: format.format(this.usage().used),
      cap: cap === null ? '' : format.format(cap),
      unit: this.transloco.translate(`admin.assistant.usage.units.${this.unit()}`),
      period: this.transloco.translate(`admin.assistant.usage.current.${this.period()}`),
      resetsAt: formatDateTime(this.usage().resetsAt, this.lang()),
    };
  });
}
