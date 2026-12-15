// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiBadge } from '@taiga-ui/kit';
import { ScriptStatus, statusAppearance, statusIcon } from '../../../model/scripting';

@Component({
  imports: [TranslocoPipe, TuiBadge],
  selector: 'kn-script-status-badge',
  styleUrl: './script-status-badge.scss',
  templateUrl: './script-status-badge.html',
  host: { '[attr.data-status]': 'status()' },
})
export class ScriptStatusBadge {
  readonly status = input.required<ScriptStatus>();

  protected readonly appearance = computed(() => statusAppearance(this.status()));
  protected readonly icon = computed(() => statusIcon(this.status()));
}
