// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiBlock } from '@taiga-ui/kit';
import { PaletteColor } from '../../model/palette-color';

let nextId = 0;

/** A palette as a group of round radio swatches. */
@Component({
  imports: [FormsModule, TranslocoPipe, TuiBlock],
  selector: 'kn-color-swatches',
  templateUrl: './color-swatches.html',
  styleUrl: './color-swatches.scss',
})
export class ColorSwatches {
  readonly palette = input.required<readonly PaletteColor[]>();
  /** The checked colour, lower case; none is checked when it is not in the palette. */
  readonly selected = input<string>('');
  readonly disabled = input(false);
  readonly testId = input.required<string>();
  /** Id of the field label that names the group. */
  readonly labelledBy = input.required<string>();
  readonly required = input(false);
  /** When set, a first choice with this text stands for "no colour" (an empty value). */
  readonly noneLabel = input<string | null>(null);
  readonly picked = output<string>();

  // Bound twice: ngModel's `name` keeps the instances apart in its radio registry, the DOM `name`
  // makes the browser treat the swatches as one group (one Tab stop, arrow keys inside).
  protected readonly name = `kn-color-swatches-${nextId++}`;
}
