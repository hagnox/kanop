// SPDX-License-Identifier: AGPL-3.0-only
import { ownColor } from './own-color';

describe('ownColor', () => {
  it('returns the colour lowercased', () => {
    expect(ownColor('#22C55E')).toBe('#22c55e');
  });

  it('has none when missing or not #rrggbb', () => {
    expect(ownColor(null)).toBeNull();
    expect(ownColor(undefined)).toBeNull();
    expect(ownColor('')).toBeNull();
    expect(ownColor('green')).toBeNull();
    expect(ownColor('#abc')).toBeNull();
  });

  it('keeps the legacy yellow as a colour like any other', () => {
    expect(ownColor('#FFCC01')).toBe('#ffcc01');
  });
});
