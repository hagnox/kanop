// SPDX-License-Identifier: AGPL-3.0-only
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSkeleton } from '@taiga-ui/kit';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { ForgeAccountApi } from '../../../core/scm/forge-account-api';
import { ConnectionAccount, ScmConnection } from '../../../model/scm';
import { userLabel } from '../../../model/user';
import { MemberCell } from '../../../shared/member-cell/member-cell';

/**
 * Accounts members linked on one forge connection, for its project's Product Owner and Scrum Master: a
 * confirmed account attributes the pull or merge requests, branches and commits it sends to that member.
 */
@Component({
  imports: [MemberCell, TranslocoPipe, TuiBadge, TuiButton, TuiButtonLoading, TuiSkeleton],
  selector: 'kn-scm-accounts',
  styleUrl: './scm-accounts.scss',
  templateUrl: './scm-accounts.html',
})
export class ScmAccounts implements OnInit {
  private readonly api = inject(ForgeAccountApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly connection = input.required<ScmConnection>();
  readonly editable = input(false);

  protected readonly accounts = signal<ConnectionAccount[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly busy = signal<number | null>(null);
  protected readonly testId = computed(() => `kn-scm-accounts-${this.connection().id}`);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.ofConnection(this.projectId(), this.connection().id).subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected confirm(account: ConnectionAccount): void {
    this.busy.set(account.id);
    this.api.confirm(this.projectId(), this.connection().id, account.id).subscribe({
      next: (confirmed) => {
        this.busy.set(null);
        this.accounts.update((accounts) =>
          accounts.map((item) => (item.id === confirmed.id ? confirmed : item)),
        );
        this.notify(
          this.transloco.translate('scm.accounts.confirmedToast', this.params(confirmed)),
          'positive',
        );
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected remove(account: ConnectionAccount): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'scm.accounts.removeTitle',
      'scm.accounts.removeConfirm',
      this.params(account),
      'scm.accounts.remove',
      'primary-destructive',
    ).subscribe(() => {
      this.busy.set(account.id);
      this.api.remove(this.projectId(), this.connection().id, account.id).subscribe({
        next: () => {
          this.busy.set(null);
          this.accounts.update((accounts) => accounts.filter((item) => item.id !== account.id));
          this.notify(
            this.transloco.translate('scm.accounts.removed', { login: account.login }),
            'positive',
          );
        },
        error: (error: unknown) => this.fail(error),
      });
    });
  }

  protected params(account: ConnectionAccount): Record<string, string> {
    return { login: account.login, name: userLabel(account.user) };
  }

  protected confirmedBy(account: ConnectionAccount): string {
    return account.confirmedBy
      ? this.transloco.translate('scm.accounts.confirmed', { name: userLabel(account.confirmedBy) })
      : this.transloco.translate('scm.accounts.confirmedNobody');
  }

  private fail(error: unknown): void {
    this.busy.set(null);
    this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
    this.load();
  }

  private notify(message: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(message, { appearance }).subscribe();
  }
}
