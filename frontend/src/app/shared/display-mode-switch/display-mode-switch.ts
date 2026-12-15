// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, model, viewChildren } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiHint, TuiHintHover } from '@taiga-ui/core';
import { DisplayMode } from '../../core/layout/display-mode';

const ICONS: Record<DisplayMode, string> = {
  list: '@tui.list',
  small: '@tui.layout-grid',
  grid: '@tui.grid-2x2',
};

/** Legacy display mode buttons of a window bar: list, small notes, large notes. */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiHint],
  selector: 'kn-display-mode-switch',
  templateUrl: './display-mode-switch.html',
  styleUrl: './display-mode-switch.scss',
})
export class DisplayModeSwitch {
  readonly modes = input.required<readonly DisplayMode[]>();
  readonly mode = model.required<DisplayMode>();
  readonly testId = input('kn-display-mode');

  protected readonly icons = ICONS;
  private readonly hints = viewChildren('modeButton', { read: TuiHintHover });

  protected pick(item: DisplayMode): void {
    this.mode.set(item);
    // The pointer is still over the button: its hint would stay over the page that just changed.
    for (const hint of this.hints()) {
      hint.close();
    }
  }
}
