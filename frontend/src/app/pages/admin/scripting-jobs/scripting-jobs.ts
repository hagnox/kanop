// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiButton, TuiHint, TuiNotificationService } from '@taiga-ui/core';
import { TuiButtonLoading, TuiPagination, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PagedList } from '../../../core/admin/paged-list';
import { ScriptingAdminApi } from '../../../core/admin/scripting-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import {
  JOB_STATUSES,
  RETRYABLE_JOB_STATUSES,
  ScriptJob,
  ScriptJobStatus,
} from '../../../model/scripting';
import { FilterSelect } from '../filter-select/filter-select';
import { ScriptStatusBadge } from '../script-status-badge/script-status-badge';

@Component({
  imports: [
    DateTimePipe,
    FilterSelect,
    ScriptStatusBadge,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiHint,
    TuiPagination,
    TuiSkeleton,
    TuiTable,
  ],
  selector: 'kn-scripting-jobs',
  styleUrl: '../admin-table.scss',
  templateUrl: './scripting-jobs.html',
})
export class ScriptingJobs {
  private readonly api = inject(ScriptingAdminApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly statuses = JOB_STATUSES;
  protected readonly status = signal<ScriptJobStatus | null>(null);
  protected readonly retrying = signal<number | null>(null);
  protected readonly placeholders = [1, 2, 3];
  protected readonly columns = [
    'name',
    'event',
    'status',
    'attempts',
    'nextAttempt',
    'error',
    'actions',
  ];
  protected readonly jobs = new PagedList<ScriptJob>((page, size) =>
    this.api.jobs(this.status(), page, size),
  );

  constructor() {
    effect(() => {
      this.status();
      untracked(() => this.jobs.load(0));
    });
  }

  protected canRetry(job: ScriptJob): boolean {
    return RETRYABLE_JOB_STATUSES.includes(job.status);
  }

  protected retry(job: ScriptJob): void {
    this.retrying.set(job.id);
    this.api.retryJob(job.id).subscribe({
      next: (updated) => {
        this.retrying.set(null);
        this.jobs.replace((item) => item.id === job.id, updated);
        this.notifications
          .open(this.transloco.translate('admin.scripting.retried'), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => {
        this.retrying.set(null);
        this.notifications
          .open(errorMessage(this.transloco, apiError(error).code), { appearance: 'negative' })
          .subscribe();
        this.jobs.load();
      },
    });
  }
}
