// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiNotification } from '@taiga-ui/core';
import { MermaidFailure } from '../../../core/docs/mermaid-renderer';

const MESSAGES: Record<MermaidFailure['failure'], string> = {
  invalid: 'docs.mermaid.error',
  timeout: 'docs.mermaid.timeout',
  unavailable: 'docs.mermaid.unavailable',
};

/** Notice above the source of a diagram the renderer could not draw, or not in time. */
@Component({
  imports: [TranslocoPipe, TuiNotification],
  selector: 'kn-diagram-notice',
  styleUrl: './diagram-notice.scss',
  templateUrl: './diagram-notice.html',
})
export class DiagramNotice {
  readonly failure = input<MermaidFailure['failure']>('invalid');
  protected readonly messages = MESSAGES;
}
