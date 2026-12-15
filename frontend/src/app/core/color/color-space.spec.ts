// SPDX-License-Identifier: AGPL-3.0-only
import {
  contrastRatio,
  fromHsv,
  fromOklch,
  parseHex,
  relativeLuminance,
  toHex,
  toHsv,
  toOklch,
} from './color-space';

describe('color space', () => {
  it('reads and writes #rrggbb, case-insensitive, lowercase out', () => {
    expect(parseHex('#FF8000')).toEqual([1, 128 / 255, 0]);
    expect(toHex(parseHex('#FF8000')!)).toBe('#ff8000');
    expect(toHex([1.2, -0.1, 0.5])).toBe('#ff0080');
  });

  it('refuses anything but a 6-digit hex colour', () => {
    for (const value of ['', '#fff', 'ff8000', '#ff80001', '#gg8000', ' #ff8000', 'red']) {
      expect(parseHex(value)).toBeNull();
    }
  });

  it('computes the WCAG relative luminance and contrast ratio', () => {
    expect(relativeLuminance(parseHex('#ffffff')!)).toBeCloseTo(1, 6);
    expect(relativeLuminance(parseHex('#000000')!)).toBe(0);
    expect(contrastRatio(parseHex('#000000')!, parseHex('#ffffff')!)).toBeCloseTo(21, 6);
    // Kanop's (Taiga's) accent on white, as measured for U.8.
    expect(contrastRatio(parseHex('#ffffff')!, parseHex('#526ed3')!)).toBeCloseTo(4.64, 2);
    expect(contrastRatio(parseHex('#526ed3')!, parseHex('#ffffff')!)).toBeCloseTo(4.64, 2);
  });

  it('converts to OKLCH and back without drift', () => {
    expect(toOklch(parseHex('#ffffff')!).l).toBeCloseTo(1, 4);
    expect(toOklch(parseHex('#ffffff')!).c).toBeCloseTo(0, 4);
    expect(toOklch(parseHex('#000000')!).l).toBeCloseTo(0, 6);
    for (const hex of ['#526ed3', '#ffcc00', '#1a237e', '#e8763a', '#27d285', '#808080']) {
      expect(toHex(fromOklch(toOklch(parseHex(hex)!)))).toBe(hex);
    }
  });

  it('keeps lightness and hue and lowers the chroma of a colour outside sRGB', () => {
    const blue = toOklch(parseHex('#0000ff')!);
    const lighter = fromOklch({ ...blue, l: 0.9 });
    expect(lighter.every((channel) => channel >= -1e-6 && channel <= 1 + 1e-6)).toBe(true);
    const result = toOklch(lighter);
    expect(result.l).toBeCloseTo(0.9, 3);
    expect(result.h).toBeCloseTo(blue.h, 1);
    expect(result.c).toBeLessThan(blue.c);
  });

  it('converts to and from HSV, and round-trips hex codes', () => {
    expect(toHsv(parseHex('#ff0000')!)).toEqual({ h: 0, s: 1, v: 1 });
    expect(toHsv(parseHex('#00ff00')!)).toEqual({ h: 120, s: 1, v: 1 });
    expect(toHsv(parseHex('#000000')!)).toEqual({ h: 0, s: 0, v: 0 });
    expect(toHex(fromHsv({ h: 240, s: 1, v: 1 }))).toBe('#0000ff');
    expect(toHex(fromHsv({ h: 60, s: 0.5, v: 1 }))).toBe('#ffff80');
    for (const hex of ['#3b82f6', '#123456', '#ffffff', '#808080', '#ef4444', '#a855f7', '#010203']) {
      expect(toHex(fromHsv(toHsv(parseHex(hex)!)))).toBe(hex);
    }
  });
});
