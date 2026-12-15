// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiCell, TuiTitle } from '@taiga-ui/core';
import { TuiBadge } from '@taiga-ui/kit';
import {
  BRAND_SURFACES,
  BrandPalette,
  BrandVariant,
  NON_TEXT_CONTRAST,
  TEXT_CONTRAST,
} from '../../../core/branding/brand-palette';
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';

export interface Swatch {
  id: 'accent' | 'textOnLight' | 'textOnDark' | 'lineOnDark';
  /** The derived colour this row is about. */
  color: string;
  /** The sample: `foreground` as text (or as an underline) on `background`, the pair measured. */
  background: string;
  foreground: string;
  line: boolean;
  ratio: number;
  target: number;
  /** Null for the accent, which is never changed. */
  adjusted: boolean | null;
}

/** Two decimals rounded down, so a ratio just under the target never reads as reaching it. */
const floor2 = (ratio: number) => Math.floor(ratio * 100) / 100;

export function swatchesOf(palette: BrandPalette): Swatch[] {
  const variant = (
    id: Swatch['id'],
    { color, ratio, adjusted }: BrandVariant,
    background: string,
    target: number,
    line = false,
  ): Swatch => ({
    id,
    color,
    background,
    foreground: color,
    line,
    ratio: floor2(ratio),
    target,
    adjusted,
  });
  return [
    {
      id: 'accent',
      color: palette.accent,
      background: palette.accent,
      foreground: palette.onAccent,
      line: false,
      ratio: floor2(palette.onAccentRatio),
      target: TEXT_CONTRAST,
      adjusted: null,
    },
    variant('textOnLight', palette.textOnLight, BRAND_SURFACES.light, TEXT_CONTRAST),
    variant('textOnDark', palette.textOnDark, BRAND_SURFACES.dark, TEXT_CONTRAST),
    variant('lineOnDark', palette.lineOnDark, BRAND_SURFACES.bar, NON_TEXT_CONTRAST, true),
  ];
}

/** The colours derived from the brand colour, with their contrast and whether they were adjusted. */
@Component({
  imports: [LocalizedNumberPipe, TranslocoPipe, TuiBadge, TuiCell, TuiTitle],
  selector: 'kn-branding-swatches',
  styleUrl: './branding-swatches.scss',
  templateUrl: './branding-swatches.html',
})
export class BrandingSwatches {
  /** Null: no brand colour, Kanop's own colours apply. */
  readonly palette = input<BrandPalette | null>(null);

  protected readonly swatches = computed(() => {
    const palette = this.palette();
    return palette ? swatchesOf(palette) : [];
  });
  protected readonly whiteText = computed(() => this.palette()?.onAccent === '#ffffff');
}
