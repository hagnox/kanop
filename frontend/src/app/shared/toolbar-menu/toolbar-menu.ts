// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, model, signal } from '@angular/core';
import { TuiButton, TuiDataList, TuiDropdown } from '@taiga-ui/core';

export interface ToolbarMenuOption<T extends string> {
  value: T;
  label: string;
  /** Shown after the label, e.g. the number of items the option keeps. */
  count?: number;
}

/**
 * Legacy window bar dropdown ("Sort by Rank", "All (16)"): a flat button showing the current
 * choice, a menu listing the options with a check on the selected one.
 */
@Component({
  imports: [TuiButton, TuiDataList, TuiDropdown],
  selector: 'kn-toolbar-menu',
  templateUrl: './toolbar-menu.html',
  styleUrl: './toolbar-menu.scss',
})
export class ToolbarMenu<T extends string> {
  readonly options = input.required<readonly ToolbarMenuOption<T>[]>();
  readonly value = model.required<T>();
  /** Text before the current choice, e.g. "Sort by". */
  readonly prefix = input('');
  readonly testId = input.required<string>();
  readonly disabled = input(false);

  protected readonly open = signal(false);

  protected current(): ToolbarMenuOption<T> | undefined {
    return this.options().find((option) => option.value === this.value());
  }

  protected pick(value: T): void {
    this.value.set(value);
    this.open.set(false);
  }
}
