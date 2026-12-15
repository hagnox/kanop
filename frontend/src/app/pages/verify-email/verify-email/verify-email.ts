// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiLink,
  TuiLoader,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { takeLinkToken } from '../../../core/auth/link-token';
import { EmailRequest } from '../../../shared/email-request/email-request';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

type State = 'checking' | 'confirmed' | 'invalid' | 'request';

/**
 * Landing page of the activation link mailed at registration. Without a usable link it offers to mail a new one,
 * with the same answer for every address.
 */
@Component({
  imports: [
    EmailRequest,
    PreferencesSwitch,
    RouterLink,
    TranslocoPipe,
    TuiButton,
    TuiCardLarge,
    TuiHeader,
    TuiLink,
    TuiLoader,
    TuiNotification,
    TuiTitle,
  ],
  selector: 'kn-verify-email',
  styleUrl: './verify-email.scss',
  templateUrl: './verify-email.html',
})
export class VerifyEmail {
  private readonly auth = inject(Auth);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  private readonly token = takeLinkToken();
  protected readonly state = signal<State>(this.token ? 'checking' : 'request');
  protected readonly send = (email: string) => this.auth.resendVerification(email);

  constructor() {
    const token = this.token;
    if (!token) {
      return;
    }
    this.auth.confirmRegistration(token).subscribe({
      next: () => this.state.set('confirmed'),
      error: (error: unknown) => {
        const { code } = apiError(error);
        this.state.set(code === 'INVALID_VERIFICATION_TOKEN' ? 'invalid' : 'request');
        if (code !== 'INVALID_VERIFICATION_TOKEN') {
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: 'negative',
              label: this.transloco.translate('verify.confirmFailed'),
            })
            .subscribe();
        }
      },
    });
  }
}
