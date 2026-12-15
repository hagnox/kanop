// SPDX-License-Identifier: AGPL-3.0-only
import { contrastRatio, parseHex } from './color-space';

// Black, not the note's #1b1b1f: with pure black and white the better of the two is always
// 4.5:1 or more, #1b1b1f gives 4.3:1 on the legacy in-progress blue.
const DARK_TEXT = '#000000';
const LIGHT_TEXT = '#ffffff';

/**
 * Text colour of the higher WCAG contrast on a user colour (feature chip, feature note, card filled
 * with its own colour): legacy's brightness rule picked white on mid tones where dark text reads better.
 */
export function readableTextColor(background: string): '#000000' | '#ffffff' {
  const rgb = parseHex(background);
  if (!rgb) {
    return DARK_TEXT;
  }
  const dark = contrastRatio(rgb, parseHex(DARK_TEXT)!);
  const light = contrastRatio(rgb, parseHex(LIGHT_TEXT)!);
  return dark >= light ? DARK_TEXT : LIGHT_TEXT;
}

/** Tags shown on a sticky note: the first `max` (three, as in legacy; null for all), and how many more there are. */
export function noteTags(
  tags: readonly string[],
  max: number | null = 3,
): { shown: string[]; more: number } {
  const shown = max === null ? [...tags] : tags.slice(0, max);
  return { shown, more: tags.length - shown.length };
}
