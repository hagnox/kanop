// SPDX-License-Identifier: AGPL-3.0-only
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiDialogService,
  TuiHint,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { TuiBlockStatus, TuiHeader } from '@taiga-ui/layout';
import { Observable } from 'rxjs';
import { ScriptingAdminApi } from '../../../core/admin/scripting-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { ReconciliationReport, ScriptFile } from '../../../model/scripting';
import { MappingReport } from '../mapping-report/mapping-report';
import { ScriptStatusBadge } from '../script-status-badge/script-status-badge';

interface ShownReport {
  name: string;
  applied: boolean;
  report: ReconciliationReport;
}

@Component({
  imports: [
    MappingReport,
    NgTemplateOutlet,
    ScriptStatusBadge,
    TranslocoPipe,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiHeader,
    TuiHint,
    TuiTable,
    TuiTitle,
  ],
  selector: 'kn-scripting-mappings',
  styleUrls: ['../admin-table.scss', './scripting-mappings.scss'],
  templateUrl: './scripting-mappings.html',
})
export class ScriptingMappings {
  private readonly api = inject(ScriptingAdminApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly files = input.required<ScriptFile[]>();

  protected readonly columns = ['name', 'file', 'status', 'message', 'actions'];
  protected readonly mappings = computed(() => this.files().filter((f) => f.kind === 'MAPPING'));
  protected readonly schedules = computed(() => this.files().filter((f) => f.kind === 'SCHEDULE'));
  protected readonly busy = signal<string | null>(null);
  protected readonly shown = signal<ShownReport | null>(null);

  protected dryRun(file: ScriptFile): void {
    this.track(`dry-${file.name}`, this.api.dryRunMapping(file.name), (report) =>
      this.shown.set({ name: file.name, applied: false, report }),
    );
  }

  protected apply(file: ScriptFile): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'admin.scripting.confirmApply.title',
      'admin.scripting.confirmApply.body',
      { name: file.name },
      'admin.scripting.confirmApply.yes',
    ).subscribe(() =>
      this.track(`apply-${file.name}`, this.api.applyMapping(file.name), (report) => {
        this.shown.set({ name: file.name, applied: true, report });
        const blocked = report.guard?.blocked ?? false;
        this.notify(
          blocked
            ? this.transloco.translate('admin.scripting.guardBlocked', {
                removed: report.guard?.removedRows ?? 0,
                managed: report.guard?.managedRows ?? 0,
              })
            : this.transloco.translate('admin.scripting.applied'),
          blocked ? 'negative' : 'positive',
        );
      }),
    );
  }

  protected runNow(file: ScriptFile): void {
    this.track(`run-${file.name}`, this.api.runSchedule(file.name), (run) =>
      this.notify(
        this.transloco.translate('admin.scripting.ranNow', {
          name: file.name,
          status: this.transloco.translate(`admin.scripting.status.${run.status}`),
        }),
        run.status === 'OK' ? 'positive' : 'warning',
      ),
    );
  }

  private track<T>(key: string, request: Observable<T>, done: (value: T) => void): void {
    this.busy.set(key);
    request.subscribe({
      next: (value) => {
        this.busy.set(null);
        done(value);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
      },
    });
  }

  private notify(text: string, appearance: 'positive' | 'negative' | 'warning'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
