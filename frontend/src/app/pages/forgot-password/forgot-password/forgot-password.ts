// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiLink } from '@taiga-ui/core';
import { Auth } from '../../../core/auth/auth';
import { EmailRequest } from '../../../shared/email-request/email-request';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

@Component({
  imports: [EmailRequest, PreferencesSwitch, RouterLink, TranslocoPipe, TuiLink],
  selector: 'kn-forgot-password',
  styleUrl: './forgot-password.scss',
  templateUrl: './forgot-password.html',
})
export class ForgotPassword {
  private readonly auth = inject(Auth);

  protected readonly send = (email: string) => this.auth.requestPasswordReset(email);
}
