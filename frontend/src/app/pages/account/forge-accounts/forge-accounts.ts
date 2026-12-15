// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge } from '@taiga-ui/layout';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { ForgeAccountApi } from '../../../core/scm/forge-account-api';
import { MyForgeAccount } from '../../../model/scm';
import { ForgeAccountRow } from '../forge-account-row/forge-account-row';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

/** Profile section: the caller's account on each forge connection of their projects. */
@Component({
  imports: [
    PageHeader,
    ForgeAccountRow,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiCardLarge,
    TuiSkeleton,
  ],
  selector: 'kn-forge-accounts',
  styleUrl: './forge-accounts.scss',
  templateUrl: './forge-accounts.html',
})
export class ForgeAccounts {
  protected readonly crumbs = settingsCrumbs('forges');
  protected readonly heading = settingsLabel('forges');
  private readonly api = inject(ForgeAccountApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly entries = signal<MyForgeAccount[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly failureCode = signal('UNKNOWN');
  /** Connection whose request is running. */
  protected readonly busy = signal<number | null>(null);
  /** Translated refusal of the last link, by connection. */
  protected readonly errors = signal<Record<number, string>>({});
  protected readonly placeholders = [1, 2];

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.mine().subscribe({
      next: (entries) => {
        this.entries.set(entries);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.failureCode.set(apiError(error).code);
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected link(entry: MyForgeAccount, login: string): void {
    this.busy.set(entry.connectionId);
    this.setError(entry.connectionId, null);
    this.api.link(entry.connectionId, login).subscribe({
      next: (updated) => {
        this.busy.set(null);
        this.replace(updated);
        const account = updated.account!;
        const key = account.confirmed ? 'forgeAccounts.relinked' : 'forgeAccounts.linked';
        this.notify(
          this.transloco.translate(key, { login: account.login, project: updated.projectName }),
          'positive',
        );
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.setError(entry.connectionId, errorMessage(this.transloco, apiError(error).code));
      },
    });
  }

  protected unlink(entry: MyForgeAccount): void {
    const login = entry.account?.login ?? '';
    confirmAction(
      this.dialogs,
      this.transloco,
      'forgeAccounts.unlinkTitle',
      'forgeAccounts.unlinkConfirm',
      { login, connection: entry.connectionName },
      'forgeAccounts.unlink',
      'primary-destructive',
    ).subscribe(() => {
      this.busy.set(entry.connectionId);
      this.api.unlink(entry.connectionId).subscribe({
        next: () => {
          this.busy.set(null);
          this.replace({ ...entry, account: null });
          this.notify(this.transloco.translate('forgeAccounts.unlinked', { login }), 'positive');
        },
        error: (error: unknown) => {
          this.busy.set(null);
          this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
        },
      });
    });
  }

  protected errorOf(entry: MyForgeAccount): string | null {
    return this.errors()[entry.connectionId] ?? null;
  }

  private replace(updated: MyForgeAccount): void {
    this.entries.update((entries) =>
      entries.map((entry) => (entry.connectionId === updated.connectionId ? updated : entry)),
    );
  }

  private setError(connectionId: number, message: string | null): void {
    this.errors.update((errors) => {
      const next = { ...errors };
      if (message === null) {
        delete next[connectionId];
      } else {
        next[connectionId] = message;
      }
      return next;
    });
  }

  private notify(message: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(message, { appearance }).subscribe();
  }
}
