// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiDay } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiCalendar,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiInput,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiBadge, TuiChevron, TuiInputDate, TuiPagination, TuiSkeleton } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { AuditAdminApi } from '../../../core/admin/audit-admin-api';
import { PagedList } from '../../../core/admin/paged-list';
import { DateTimePipe } from '../../../core/i18n/date-time-pipe';
import { SEARCH_DEBOUNCE_MS } from '../../../core/search';
import {
  AUDIT_ACTIONS,
  AUDIT_EXPORT_FORMATS,
  AUDIT_OUTCOMES,
  AuditAction,
  AuditEvent,
  AuditFilter,
  AuditOutcome,
} from '../../../model/audit';
import { AuditRetention } from '../audit-retention/audit-retention';
import { FilterSelect } from '../filter-select/filter-select';
import { PageHeader } from '../../../shared/page-header/page-header';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';

/** Administration > Audit log: the instance audit trail, filtered and paged by the server. */
@Component({
  imports: [
    PageHeader,
    AuditRetention,
    DateTimePipe,
    FilterSelect,
    FormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiCalendar,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiInput,
    TuiInputDate,
    TuiLabel,
    TuiPagination,
    TuiSkeleton,
    TuiTable,
    TuiTextfield,
  ],
  selector: 'kn-admin-audit',
  styleUrls: ['../admin-page.scss', '../admin-table.scss', './admin-audit.scss'],
  templateUrl: './admin-audit.html',
})
export class AdminAudit {
  protected readonly crumbs = settingsCrumbs('audit');
  protected readonly heading = settingsLabel('audit');
  private readonly api = inject(AuditAdminApi);

  protected readonly actions = AUDIT_ACTIONS;
  protected readonly outcomes = AUDIT_OUTCOMES;
  protected readonly action = signal<AuditAction | null>(null);
  protected readonly outcome = signal<AuditOutcome | null>(null);
  protected readonly from = signal<TuiDay | null>(null);
  protected readonly to = signal<TuiDay | null>(null);
  protected readonly actor = signal('');
  private readonly actorQuery = toSignal(
    toObservable(this.actor).pipe(
      map((text) => text.trim() || null),
      debounceTime(SEARCH_DEBOUNCE_MS),
      distinctUntilChanged(),
    ),
    { initialValue: null },
  );

  protected readonly placeholders = [1, 2, 3];
  protected readonly columns = [
    'occurredAt',
    'actor',
    'action',
    'outcome',
    'target',
    'detail',
    'ipAddress',
  ];
  private readonly filter = computed<AuditFilter>(() => ({
    from: this.from()?.toJSON() ?? null,
    to: this.to()?.toJSON() ?? null,
    actor: this.actorQuery(),
    action: this.action(),
    outcome: this.outcome(),
  }));
  protected readonly events = new PagedList<AuditEvent>((page, size) =>
    this.api.events(untracked(this.filter), page, size),
  );
  protected readonly exports = computed(() =>
    AUDIT_EXPORT_FORMATS.map((format) => ({
      format,
      url: this.api.exportUrl(this.filter(), format),
    })),
  );

  constructor() {
    effect(() => {
      this.filter();
      untracked(() => this.events.load(0));
    });
  }
}
