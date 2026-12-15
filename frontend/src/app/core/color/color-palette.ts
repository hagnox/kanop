// SPDX-License-Identifier: AGPL-3.0-only
import { PaletteColor } from '../../model/palette-color';

// Mid-tone hues readable on both themes; yellow is left out because it reads as the blocked-task warning.
export const COLOR_PALETTE: readonly string[] = [
  '#3b82f6',
  '#14b8a6',
  '#22c55e',
  '#a855f7',
  '#ec4899',
  '#f97316',
  '#6366f1',
  '#ef4444',
];

export const COLOR_NAMES: Readonly<Record<string, string>> = {
  '#3b82f6': 'blue',
  '#14b8a6': 'teal',
  '#22c55e': 'green',
  '#a855f7': 'purple',
  '#ec4899': 'pink',
  '#f97316': 'orange',
  '#6366f1': 'indigo',
  '#ef4444': 'red',
};

export function nextColor(used: readonly string[]): string {
  const taken = new Set(used.map((color) => color.toLowerCase()));
  return (
    COLOR_PALETTE.find((color) => !taken.has(color)) ??
    COLOR_PALETTE[used.length % COLOR_PALETTE.length]
  );
}

/** The palette offered for features, stories and tasks, with the names screen readers announce. */
export const OWN_PALETTE: readonly PaletteColor[] = COLOR_PALETTE.map((value) => ({
  value,
  name: COLOR_NAMES[value],
}));
