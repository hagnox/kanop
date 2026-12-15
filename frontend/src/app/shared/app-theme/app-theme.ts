// SPDX-License-Identifier: AGPL-3.0-only
import { Directive, inject } from '@angular/core';
import {
  TUI_DARK_MODE,
  TuiDropdownOptionsDirective,
  tuiDropdownOptionsProvider,
} from '@taiga-ui/core';

/**
 * Gives its element the theme of the app. A Taiga dropdown takes the theme of the closest
 * `[tuiTheme]` of its trigger, and the navigation header is always dark: a trigger in the header
 * sits in a `knAppTheme` wrapper so its list follows the app theme (the trigger itself keeps
 * `tuiTheme="dark"` to match the header).
 *
 * The header also gives its dropdowns Taiga's `dropdown-navigation` appearance, whose ground is
 * mixed from `--tui-theme-color` (black outside the header): with the light theme the list had
 * dark text on that dark ground. The wrapper puts back the default appearance, through the options
 * directive when the wrapper has one (`tuiDropdownAlign`...: it takes its defaults from the header),
 * else through the provider.
 */
@Directive({
  selector: '[knAppTheme]',
  providers: [tuiDropdownOptionsProvider({ appearance: '' })],
  host: { '[attr.tuiTheme]': 'dark() ? "dark" : "light"' },
})
export class AppTheme {
  protected readonly dark = inject(TUI_DARK_MODE);

  constructor() {
    const options = inject(TuiDropdownOptionsDirective, { self: true, optional: true });
    if (options) {
      options.appearance = '';
    }
  }
}
