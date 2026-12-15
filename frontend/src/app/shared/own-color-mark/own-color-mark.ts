// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiHint } from '@taiga-ui/core';
import { COLOR_NAMES } from '../../core/color/color-palette';

/**
 * A list row's own colour (task, story) as a small square before its number, named for screen
 * readers and in a hint. Without a colour the square's room stays empty so the numbers line up.
 * Cards are filled with the same colour (`card-owned` in `_card.scss`).
 */
@Component({
  imports: [TranslocoPipe, TuiHint],
  selector: 'kn-own-color-mark',
  styleUrl: './own-color-mark.scss',
  templateUrl: './own-color-mark.html',
})
export class OwnColorMark {
  /** The resolved own colour (`ownColor`), null for none. */
  readonly color = input.required<string | null>();

  protected readonly paletteName = computed(() => {
    const color = this.color();
    return color ? (COLOR_NAMES[color.toLowerCase()] ?? null) : null;
  });
}
