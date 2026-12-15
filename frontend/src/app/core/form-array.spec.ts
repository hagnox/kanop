// SPDX-License-Identifier: AGPL-3.0-only
import { FormArray, FormControl } from '@angular/forms';
import { moveControl } from './form-array';

describe('moveControl', () => {
  const rows = () => new FormArray(['a', 'b', 'c'].map((value) => new FormControl(value)));

  it('moves a row and marks the list dirty', () => {
    const list = rows();
    expect(moveControl(list, 0, 2)).toBe(true);
    expect(list.value).toEqual(['b', 'c', 'a']);
    expect(list.dirty).toBe(true);
  });

  it('does nothing for the same index or outside the list', () => {
    const list = rows();
    expect(moveControl(list, 1, 1)).toBe(false);
    expect(moveControl(list, 0, -1)).toBe(false);
    expect(moveControl(list, 2, 3)).toBe(false);
    expect(list.value).toEqual(['a', 'b', 'c']);
    expect(list.dirty).toBe(false);
  });
});
