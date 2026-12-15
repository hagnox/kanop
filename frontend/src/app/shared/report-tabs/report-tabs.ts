// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiFade, TuiSegmented } from '@taiga-ui/kit';

/**
 * Segmented tabs over a report (release and sprint charts, Scrum and Kanban reports). Each tab
 * says whether it is the chosen one, which Taiga's segmented control does not tell screen readers.
 */
@Component({
  imports: [TranslocoPipe, TuiSegmented],
  selector: 'kn-report-tabs',
  hostDirectives: [TuiFade],
  // Taiga styles the fade through the attribute, which a host directive does not add.
  host: { tuiFade: '' },
  styleUrl: './report-tabs.scss',
  templateUrl: './report-tabs.html',
})
export class ReportTabs {
  readonly tabs = input.required<readonly string[]>();
  readonly active = input.required<string>();
  /** Translation key prefix of the tab names, such as `reports.release.tabs.`. */
  readonly labelPrefix = input.required<string>();
  readonly label = input.required<string>();
  /** Gives `<testid>-tabs` and `<testid>-tab-<name>`. */
  readonly testid = input.required<string>();
  /** Index of the tab picked. */
  readonly selected = output<number>();

  protected readonly index = computed(() => this.tabs().indexOf(this.active()));
}
