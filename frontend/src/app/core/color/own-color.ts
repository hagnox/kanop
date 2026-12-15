// SPDX-License-Identifier: AGPL-3.0-only
import { parseHex } from './color-space';
import { readableTextColor } from './note-color';

/** The colour an item was given, lowercased, or null when it has none (missing or not `#rrggbb`). */
export function ownColor(color: string | null | undefined): string | null {
  return color && parseHex(color) ? color.toLowerCase() : null;
}

/** Text colour on a card filled with its own colour (`ownColor`), as on a feature note; null for none. */
export function ownTextColor(own: string | null): string | null {
  return own ? readableTextColor(own) : null;
}
