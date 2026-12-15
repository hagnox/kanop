// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiTable } from '@taiga-ui/addon-table';
import { TuiNotification } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import {
  RECONCILIATION_ACTIONS,
  ReconciliationAction,
  ReconciliationReport,
  actionAppearance,
  actionCounts,
} from '../../../model/scripting';

@Component({
  imports: [TranslocoPipe, TuiBadge, TuiNotification, TuiTable],
  selector: 'kn-mapping-report',
  styleUrls: ['../admin-table.scss', './mapping-report.scss'],
  templateUrl: './mapping-report.html',
})
export class MappingReport {
  readonly report = input.required<ReconciliationReport>();

  protected readonly columns = ['action', 'project', 'user', 'previousRoles', 'roles', 'reason'];
  protected readonly counts = computed(() => {
    const counts = actionCounts(this.report());
    return RECONCILIATION_ACTIONS.filter((action) => counts[action] > 0).map((action) => ({
      action,
      count: counts[action],
    }));
  });
  protected readonly guardParams = computed(() => {
    const guard = this.report().guard;
    return { removed: guard?.removedRows ?? 0, managed: guard?.managedRows ?? 0 };
  });

  protected appearance(action: ReconciliationAction): string {
    return actionAppearance(action);
  }
}
