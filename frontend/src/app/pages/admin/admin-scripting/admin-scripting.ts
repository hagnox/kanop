// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiButton, TuiNotificationService } from '@taiga-ui/core';
import { TuiBadge, TuiButtonLoading, TuiSkeleton, TuiTabs } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { ScriptingAdminApi } from '../../../core/admin/scripting-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import { ScriptingStatus } from '../../../model/scripting';
import { ScriptingFiles } from '../scripting-files/scripting-files';
import { ScriptingJobs } from '../scripting-jobs/scripting-jobs';
import { ScriptingMappings } from '../scripting-mappings/scripting-mappings';
import { ScriptingRuns } from '../scripting-runs/scripting-runs';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

export const SCRIPTING_TABS = ['files', 'runs', 'jobs', 'mappings'] as const;

@Component({
  imports: [
    PageHeader,
    DateTimePipe,
    ScriptingFiles,
    ScriptingJobs,
    ScriptingMappings,
    ScriptingRuns,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiSkeleton,
    TuiTabs,
  ],
  selector: 'kn-admin-scripting',
  styleUrls: ['../admin-page.scss', './admin-scripting.scss'],
  templateUrl: './admin-scripting.html',
})
export class AdminScripting {
  protected readonly crumbs = settingsCrumbs('scripting');
  protected readonly heading = settingsLabel('scripting');
  private readonly api = inject(ScriptingAdminApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  protected readonly tabs = SCRIPTING_TABS;
  protected readonly tab = signal(0);
  protected readonly status = signal<ScriptingStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly failureCode = signal<string | null>(null);
  protected readonly reloading = signal(false);
  protected readonly placeholders = [1, 2, 3];

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    this.api.status().subscribe({
      next: (status) => {
        this.status.set(status);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureCode.set(apiError(error).code);
      },
    });
  }

  protected reload(): void {
    this.reloading.set(true);
    this.api.reload().subscribe({
      next: (status) => {
        this.reloading.set(false);
        this.status.set(status);
        this.notify(this.transloco.translate('admin.scripting.reloaded'), 'positive');
      },
      error: (error: unknown) => {
        this.reloading.set(false);
        this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
      },
    });
  }

  private notify(text: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
