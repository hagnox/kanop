// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputNumber, TuiSkeleton } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';
import { AuditAdminApi } from '../../../core/admin/audit-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { AUDIT_RETENTION_MAX_DAYS, AUDIT_RETENTION_MIN_DAYS } from '../../../model/audit';

/** How long the audit log keeps its events; older ones are purged every hour by the server. */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiHeader,
    TuiInputNumber,
    TuiLabel,
    TuiSkeleton,
    TuiTextfield,
    TuiTitle,
  ],
  selector: 'kn-audit-retention',
  styleUrl: './audit-retention.scss',
  templateUrl: './audit-retention.html',
})
export class AuditRetention {
  private readonly api = inject(AuditAdminApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly min = AUDIT_RETENTION_MIN_DAYS;
  protected readonly max = AUDIT_RETENTION_MAX_DAYS;
  protected readonly saved = signal<number | null>(null);
  protected readonly days = signal<number | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    this.api.settings().subscribe({
      next: ({ retentionDays }) => {
        this.saved.set(retentionDays);
        this.days.set(retentionDays);
      },
      error: (error: unknown) =>
        this.notify(errorMessage(this.transloco, apiError(error).code), 'negative'),
    });
  }

  protected valid(days: number | null): days is number {
    return days !== null && days >= this.min && days <= this.max;
  }

  protected save(): void {
    const days = this.days();
    if (!this.valid(days) || days === this.saved()) {
      return;
    }
    this.saving.set(true);
    this.api.updateSettings({ retentionDays: days }).subscribe({
      next: ({ retentionDays }) => {
        this.saving.set(false);
        this.saved.set(retentionDays);
        this.notify(this.transloco.translate('admin.audit.retention.saved'), 'positive');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
      },
    });
  }

  private notify(text: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
