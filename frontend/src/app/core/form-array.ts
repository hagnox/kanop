// SPDX-License-Identifier: AGPL-3.0-only
import { FormArray } from '@angular/forms';

/**
 * Moves a row of an ordered form list to another index and marks the list dirty. False when the
 * move goes nowhere (same index or out of range).
 */
export function moveControl(rows: FormArray, from: number, to: number): boolean {
  if (from === to || to < 0 || to >= rows.length) {
    return false;
  }
  const row = rows.controls[from];
  rows.removeAt(from, { emitEvent: false });
  rows.insert(to, row);
  rows.markAsDirty();
  return true;
}
