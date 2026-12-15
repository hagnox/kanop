// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiInput, TuiTextfield } from '@taiga-ui/core';

/** Search field of the page toolbar: filters what the page already loaded, as the user types. */
@Component({
  imports: [FormsModule, TuiInput, TuiTextfield],
  selector: 'kn-page-search',
  templateUrl: './page-search.html',
  styleUrl: './page-search.scss',
})
export class PageSearch {
  readonly value = model('');
  /** Already translated, e.g. "Search stories". */
  readonly label = input.required<string>();
  /** `data-testid` of the input. */
  readonly testId = input.required<string>();
}
