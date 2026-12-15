// SPDX-License-Identifier: AGPL-3.0-only
import { contrastRatio, parseHex } from './color-space';
import { noteTags, readableTextColor } from './note-color';

describe('noteTags', () => {
  it('shows three tags and counts the others', () => {
    expect(noteTags(['a', 'b', 'c', 'd', 'e'])).toEqual({ shown: ['a', 'b', 'c'], more: 2 });
    expect(noteTags(['a'])).toEqual({ shown: ['a'], more: 0 });
  });

  it('shows every tag without a cap, the room deciding', () => {
    expect(noteTags(['a', 'b', 'c', 'd', 'e'], null)).toEqual({
      shown: ['a', 'b', 'c', 'd', 'e'],
      more: 0,
    });
  });
});

describe('readableTextColor', () => {
  it('picks the text colour of the higher contrast, at least 4.5:1 on any colour', () => {
    expect(readableTextColor('#ffcc01')).toBe('#000000');
    expect(readableTextColor('#7a1f1f')).toBe('#ffffff');
    // Mid blue: legacy's brightness rule gives white (3.7:1), black reads at 5.7:1.
    expect(readableTextColor('#3b82f6')).toBe('#000000');
    for (const color of ['#ff3e33', '#297afc', '#27d285', '#c88cff', '#000000', '#ffffff']) {
      const text = parseHex(readableTextColor(color))!;
      expect(contrastRatio(parseHex(color)!, text)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('falls back to black for an unreadable colour', () => {
    expect(readableTextColor('blue')).toBe('#000000');
  });
});
