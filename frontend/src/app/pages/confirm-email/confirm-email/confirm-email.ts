// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiLoader, TuiNotification, TuiTitle } from '@taiga-ui/core';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { apiError } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { takeLinkToken } from '../../../core/auth/link-token';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

type State = 'checking' | 'confirmed' | 'invalid' | 'taken' | 'failed';

/**
 * Landing page of the link mailed to a new e-mail address. It works signed in or not: the link proves the
 * mailbox. A new link is asked for from the profile, where the pending address is shown.
 */
@Component({
  imports: [
    PreferencesSwitch,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiLoader,
    TuiNotification,
    TuiTitle,
  ],
  selector: 'kn-confirm-email',
  styleUrl: './confirm-email.scss',
  templateUrl: './confirm-email.html',
})
export class ConfirmEmail {
  private readonly auth = inject(Auth);

  private readonly token = takeLinkToken();
  protected readonly state = signal<State>(this.token ? 'checking' : 'invalid');

  constructor() {
    const token = this.token;
    if (!token) {
      return;
    }
    this.auth.confirmEmailChange(token).subscribe({
      next: () => {
        this.state.set('confirmed');
        this.auth.loadMe().subscribe();
      },
      error: (error: unknown) => {
        const { code } = apiError(error);
        this.state.set(
          code === 'INVALID_VERIFICATION_TOKEN'
            ? 'invalid'
            : code === 'EMAIL_TAKEN'
              ? 'taken'
              : 'failed',
        );
      },
    });
  }
}
