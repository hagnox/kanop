// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { AssistantMessage } from '../../../model/assistant';
import { isDeletion, parseObject } from '../../../core/assistant/assistant-items';
import { assistantLabels } from '../../../core/assistant/assistant-labels';

export interface ConfirmationRow {
  field: string;
  label: string;
  before: string | null;
  after: string;
}

/**
 * A change the assistant asks to make, waiting for the user: what changes (before -> after) and
 * Confirm / Cancel. A deletion names the item it deletes.
 */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiButtonLoading, TuiIcon],
  selector: 'kn-assistant-confirmation',
  styleUrl: './assistant-confirmation.scss',
  templateUrl: './assistant-confirmation.html',
})
export class AssistantConfirmation {
  readonly message = input.required<AssistantMessage>();
  /** Another turn is under way: the buttons wait for it. */
  readonly busy = input(false);
  readonly confirmed = output<number>();
  readonly cancelled = output<number>();

  protected readonly labels = assistantLabels();
  protected readonly running = computed(() => this.message().confirmation === 'RUNNING');
  protected readonly deletion = computed(() => isDeletion(this.message().toolName));
  protected readonly action = computed(() => this.labels.tool(this.message().toolName ?? ''));
  private readonly before = computed(() => parseObject(this.message().before));
  /** Name of the item the change is about, as it was read before. */
  protected readonly itemName = computed(() => {
    const name = this.before()?.['name'];
    return typeof name === 'string' && name.trim() ? name : null;
  });
  /** Key of the item (KAN-12), for the kinds that have one. */
  protected readonly itemKey = computed(() => {
    const key = this.before()?.['ref'];
    return typeof key === 'string' && key.trim() ? key : null;
  });

  protected readonly rows = computed<ConfirmationRow[]>(() => {
    const args = this.message().arguments ?? {};
    const before = this.before();
    return Object.entries(args)
      .filter(([field, value]) => field !== 'projectId' && !(before && before['id'] === value))
      .map(([field, value]) => ({
        field,
        label: this.labels.field(field),
        before: before && field in before ? shown(before[field]) : null,
        after: shown(value),
      }));
  });
}

function shown(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? '—' : value.map((item) => shown(item)).join(', ');
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
