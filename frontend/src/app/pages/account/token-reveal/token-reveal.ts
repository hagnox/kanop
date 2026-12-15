// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiNotification } from '@taiga-ui/core';
import { TuiButtonCopy } from '@taiga-ui/kit';
import { CreatedAccessToken, mcpClientConfig } from '../../../model/token';

@Component({
  imports: [TranslocoPipe, TuiButton, TuiButtonCopy, TuiNotification],
  selector: 'kn-token-reveal',
  styleUrl: './token-reveal.scss',
  templateUrl: './token-reveal.html',
})
export class TokenReveal {
  readonly token = input.required<CreatedAccessToken>();
  readonly mcpUrl = input.required<string>();
  /** False while the MCP server is off: the setup would not connect. */
  readonly mcpShown = input(true);
  readonly dismissed = output<void>();

  protected readonly config = computed(() => mcpClientConfig(this.mcpUrl(), this.token().token));
}
