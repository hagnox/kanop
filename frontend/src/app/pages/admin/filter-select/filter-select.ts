// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, input, model } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TuiDropdown, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiChevron, TuiDataListWrapper, TuiSelect } from '@taiga-ui/kit';

const ALL = '';

@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-filter-select',
  styleUrl: './filter-select.scss',
  templateUrl: './filter-select.html',
})
export class FilterSelect<T extends string> {
  private readonly transloco = inject(TranslocoService);

  readonly label = input.required<string>();
  readonly options = input.required<readonly T[]>();
  readonly optionKeyPrefix = input.required<string>();
  readonly testId = input.required<string>();
  readonly value = model<T | null>(null);

  protected readonly items = computed<string[]>(() => [ALL, ...this.options()]);
  protected readonly selected = computed<string>(() => this.value() ?? ALL);

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly stringify = computed(() => {
    this.translation();
    const prefix = this.optionKeyPrefix();
    return (item: string): string =>
      this.transloco.translate(item === ALL ? 'admin.all' : `${prefix}${item}`);
  });

  protected select(item: string | null): void {
    this.value.set(item ? (item as T) : null);
  }
}
