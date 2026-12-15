// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiCell,
  TuiIcon,
  TuiNotification,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { OAuthConsentApi } from '../../../core/auth/oauth-consent';
import { OAuthConsent, SCOPE_DESCRIPTIONS } from '../../../model/oauth-consent';
import { PreferencesSwitch } from '../../../shared/preferences-switch/preferences-switch';

type Answer = 'allow' | 'cancel';

/**
 * Where the authorization server sends the user when an OAuth client (an MCP client, a command line
 * tool) asks for access: the client, the scopes, Allow and Cancel. Both answers go back to the client.
 */
@Component({
  imports: [
    PreferencesSwitch,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiCell,
    TuiHeader,
    TuiIcon,
    TuiNotification,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-consent',
  styleUrl: './consent.scss',
  templateUrl: './consent.html',
})
export class Consent {
  private readonly api = inject(OAuthConsentApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly clientId = this.query.get('client_id');
  private readonly scope = this.query.get('scope') ?? '';
  private readonly state = this.query.get('state');

  protected readonly complete = !!this.clientId && !!this.state;
  protected readonly consent = signal<OAuthConsent | null>(null);
  protected readonly failed = signal(false);
  protected readonly sending = signal<Answer | null>(null);

  constructor() {
    if (this.complete) {
      this.api.details(this.clientId!, this.scope).subscribe({
        next: (consent) => this.consent.set(consent),
        error: () => this.failed.set(true),
      });
    }
  }

  protected description(scope: string): string {
    const key = SCOPE_DESCRIPTIONS[scope];
    return key ? this.transloco.translate(key) : scope;
  }

  protected answer(answer: Answer): void {
    const consent = this.consent();
    if (!consent || this.sending()) {
      return;
    }
    this.sending.set(answer);
    const scopes = answer === 'allow' ? consent.scopes : [];
    this.api.answer(consent.clientId, this.state!, scopes).subscribe({
      next: (redirectUri) => this.assignLocation(redirectUri),
      error: () => {
        this.sending.set(null);
        this.notifications
          .open(this.transloco.translate('consent.answerError'), { appearance: 'negative' })
          .subscribe();
      },
    });
  }

  protected assignLocation(url: string): void {
    window.location.assign(url);
  }
}
