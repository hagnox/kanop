// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';

/** One step of a legacy workflow bar: its label key and the color token of its state. */
export interface WorkflowStep {
  readonly state: string;
  readonly labelKey: string;
}

/** Legacy "Story workflow" bar: every state as a colored segment, the current one highlighted. */
@Component({
  imports: [TranslocoPipe, TuiHint],
  selector: 'kn-workflow-bar',
  templateUrl: './workflow-bar.html',
  styleUrl: './workflow-bar.scss',
})
export class WorkflowBar {
  readonly steps = input.required<readonly WorkflowStep[]>();
  readonly current = input.required<string>();
}
