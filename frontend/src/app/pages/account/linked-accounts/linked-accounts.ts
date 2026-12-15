// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDialogService, TuiNotificationService, TuiTitle } from '@taiga-ui/core';
import { TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiHeader } from '@taiga-ui/layout';
import { forkJoin } from 'rxjs';
import { apiError, errorMessage } from '../../../core/api-error';
import { Auth } from '../../../core/auth/auth';
import { confirmAction } from '../../../core/confirm';
import { IdentityApi } from '../../../core/identities/identity-api';
import { appUrl } from '../../../core/app-url';
import { isSameOrigin } from '../../../core/same-origin';
import { LinkedIdentity } from '../../../model/identity';
import { SsoProvider } from '../../../model/user';

/** Linked SSO accounts, a part of Settings > Security. */
@Component({
  imports: [
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiHeader,
    TuiSkeleton,
    TuiTitle,
  ],
  selector: 'kn-linked-accounts',
  styleUrl: './linked-accounts.scss',
  templateUrl: './linked-accounts.html',
})
export class LinkedAccounts {
  private readonly api = inject(IdentityApi);
  private readonly auth = inject(Auth);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly identities = signal<LinkedIdentity[]>([]);
  protected readonly providers = signal<SsoProvider[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  protected readonly linking = signal<string | null>(null);
  protected readonly placeholders = [1, 2];
  protected readonly available = computed(() =>
    this.providers().filter((p) => !this.identities().some((i) => i.provider === p.id)),
  );

  constructor() {
    this.load();
    this.reportLinkOutcome();
  }

  protected providerName(identity: LinkedIdentity): string {
    return this.providers().find((p) => p.id === identity.provider)?.name ?? identity.provider;
  }

  protected formatDate(iso: string): string {
    return new Intl.DateTimeFormat(this.lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso),
    );
  }

  protected load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
    }
    this.failed.set(false);
    forkJoin({ identities: this.api.list(), config: this.auth.loadConfig() }).subscribe({
      next: ({ identities, config }) => {
        this.identities.set(identities);
        this.providers.set([...config.oidcProviders, ...config.saml2Providers]);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (silent) {
          this.notifyError(apiError(error).code);
          return;
        }
        this.failureCode.set(apiError(error).code);
        this.failed.set(true);
      },
    });
  }

  protected link(provider: SsoProvider): void {
    if (this.linking()) {
      return;
    }
    this.linking.set(provider.id);
    this.api.link(provider.id).subscribe({
      next: ({ loginUrl }) => {
        const url = appUrl(loginUrl);
        if (isSameOrigin(url)) {
          this.assignLocation(url);
          return;
        }
        this.linking.set(null);
        this.notifyError('UNKNOWN');
      },
      error: (error: unknown) => {
        this.linking.set(null);
        this.notifyError(apiError(error).code);
      },
    });
  }

  protected unlink(identity: LinkedIdentity): void {
    const name = this.providerName(identity);
    confirmAction(
      this.dialogs,
      this.transloco,
      'identities.unlinkTitle',
      'identities.unlinkConfirm',
      { name },
      'identities.unlink',
      'primary-destructive',
    ).subscribe(() =>
      this.api.unlink(identity.id).subscribe({
        next: () => {
          this.notifications
            .open(this.transloco.translate('identities.unlinked', { name }), {
              appearance: 'positive',
            })
            .subscribe();
          this.load(true);
        },
        error: (error: unknown) => {
          this.notifyError(apiError(error).code);
          this.load(true);
        },
      }),
    );
  }

  protected assignLocation(url: string): void {
    window.location.assign(url);
  }

  private reportLinkOutcome(): void {
    const params = this.route.snapshot.queryParamMap;
    const error = params.get('error');
    if (!params.has('linked') && !error) {
      return;
    }
    void this.router.navigate([], {
      queryParams: { linked: null, error: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.transloco.load(this.transloco.getActiveLang()).subscribe(() => {
      if (error) {
        this.notifyError(error.toUpperCase());
        return;
      }
      this.notifications
        .open(this.transloco.translate('identities.linkedSuccess'), { appearance: 'positive' })
        .subscribe();
    });
  }

  private notifyError(code: string): void {
    this.notifications
      .open(errorMessage(this.transloco, code), { appearance: 'negative' })
      .subscribe();
  }
}
