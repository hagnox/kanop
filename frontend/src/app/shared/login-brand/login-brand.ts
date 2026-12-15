// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTitle } from '@taiga-ui/core';
import { TuiHeader } from '@taiga-ui/layout';
import { AppLogo } from '../app-logo/app-logo';

/**
 * Top of the sign-in card: logo, title, welcome line with the product name and the login message.
 * The message is plain text (no link, no markup): an administrator token is enough to change it,
 * so it must not be able to turn the sign-in page into a phishing page.
 */
@Component({
  imports: [AppLogo, TranslocoPipe, TuiHeader, TuiTitle],
  selector: 'kn-login-brand',
  styleUrl: './login-brand.scss',
  templateUrl: './login-brand.html',
})
export class LoginBrand {
  readonly name = input.required<string>();
  /** Logo URL for the card's theme; null shows the Kanop mark. */
  readonly logo = input<string | null>(null);
  readonly message = input<string | null>(null);
}
