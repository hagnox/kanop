// SPDX-License-Identifier: AGPL-3.0-only
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiButton, TuiHint } from '@taiga-ui/core';
import { TuiPagination, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PagedList } from '../../../core/admin/paged-list';
import { ScriptingAdminApi } from '../../../core/admin/scripting-admin-api';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import {
  RUN_STATUSES,
  SCRIPT_KINDS,
  ScriptKind,
  ScriptRun,
  ScriptRunStatus,
  formatDuration,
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
    TuiHint,
    TuiPagination,
    TuiSkeleton,
    TuiTable,
  ],
  selector: 'kn-scripting-runs',
  styleUrl: '../admin-table.scss',
  templateUrl: './scripting-runs.html',
})
export class ScriptingRuns {
  private readonly api = inject(ScriptingAdminApi);

  protected readonly kinds = SCRIPT_KINDS;
  protected readonly statuses = RUN_STATUSES;
  protected readonly kind = signal<ScriptKind | null>(null);
  protected readonly status = signal<ScriptRunStatus | null>(null);
  protected readonly placeholders = [1, 2, 3];
  protected readonly columns = [
    'startedAt',
    'kind',
    'name',
    'trigger',
    'status',
    'duration',
    'runAs',
    'error',
  ];
  protected readonly runs = new PagedList<ScriptRun>((page, size) =>
    this.api.runs({ kind: this.kind(), status: this.status() }, page, size),
  );
  protected readonly duration = formatDuration;

  constructor() {
    effect(() => {
      this.kind();
      this.status();
      untracked(() => this.runs.load(0));
    });
  }
}
