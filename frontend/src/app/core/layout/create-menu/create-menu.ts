// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TUI_BREAKPOINT, TuiButton, TuiDataList, TuiDropdown } from '@taiga-ui/core';
import { TuiChevron } from '@taiga-ui/kit';
import { AppTheme } from '../../../shared/app-theme/app-theme';
import { CreateAction, CreateActions } from '../create-actions/create-actions';

/** Header "Create" button: the actions the open screen registered (a story, a task...). */
@Component({
  imports: [AppTheme, TranslocoPipe, TuiButton, TuiChevron, TuiDataList, TuiDropdown],
  selector: 'kn-create-menu',
  styleUrl: './create-menu.scss',
  templateUrl: './create-menu.html',
})
export class CreateMenu {
  protected readonly actions = inject(CreateActions).actions;
  protected readonly open = signal(false);
  /** Below 768 px the button keeps its plus icon; its name stays for assistive technologies. */
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  protected readonly compact = computed(() => this.breakpoint() === 'mobile');

  protected run(action: CreateAction): void {
    this.open.set(false);
    action.run();
  }
}
