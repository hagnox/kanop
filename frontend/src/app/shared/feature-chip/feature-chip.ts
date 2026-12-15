// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TuiHint } from '@taiga-ui/core';
import { TuiChip } from '@taiga-ui/kit';
import { readableTextColor } from '../../core/color/note-color';

/**
 * Feature of a card as a chip of the feature colour (the card's left band has the same colour), its
 * text in black or white, whichever contrasts more: the colour is the user's, the same in both
 * themes. A long name ends with an ellipsis, the full name in a hint. Its shape and icon set it apart
 * from the tags beside it.
 */
@Component({
  imports: [TuiChip, TuiHint],
  selector: 'kn-feature-chip',
  styleUrl: './feature-chip.scss',
  templateUrl: './feature-chip.html',
})
export class FeatureChip {
  readonly name = input.required<string>();
  readonly color = input.required<string>();

  protected readonly text = computed(() => readableTextColor(this.color()));
}
