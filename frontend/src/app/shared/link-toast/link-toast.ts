// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { TuiPortalContext } from '@taiga-ui/cdk';
import { TuiLink, TuiNotificationOptions } from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';

export interface LinkToastData {
  text: string;
  /** Label of the link that follows the text. */
  link: string;
  commands: (string | number)[];
  queryParams?: Params;
}

/** A toast whose message ends with a link to what the action made, such as a new story. */
@Component({
  imports: [RouterLink, TuiLink],
  selector: 'kn-link-toast',
  styleUrl: './link-toast.scss',
  templateUrl: './link-toast.html',
})
export class LinkToast {
  protected readonly context =
    injectContext<TuiPortalContext<TuiNotificationOptions<LinkToastData>>>();
  protected readonly data = this.context.data;

  protected follow(): void {
    this.context.$implicit.complete();
  }
}
