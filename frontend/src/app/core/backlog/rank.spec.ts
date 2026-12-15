// SPDX-License-Identifier: AGPL-3.0-only
import { moveItem, neighbourIndex, rankOfIndex } from './rank';

describe('rank helpers', () => {
  it('moves an item without mutating the input', () => {
    const input = ['a', 'b', 'c', 'd'];
    expect(moveItem(input, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(input, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(input).toEqual(['a', 'b', 'c', 'd']);
  });

  it('clamps the target and ignores invalid or no-op moves', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, -4)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });

  it('converts an index to a 1-based rank', () => {
    expect(rankOfIndex(0)).toBe(1);
    expect(rankOfIndex(4)).toBe(5);
  });

  it('finds the neighbour for keyboard moves', () => {
    expect(neighbourIndex(0, -1, 3)).toBeNull();
    expect(neighbourIndex(2, 1, 3)).toBeNull();
    expect(neighbourIndex(1, -1, 3)).toBe(0);
    expect(neighbourIndex(1, 1, 3)).toBe(2);
  });
});
