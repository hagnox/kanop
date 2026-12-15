// SPDX-License-Identifier: AGPL-3.0-only
import { contrastRatio, parseHex, toOklch } from '../color/color-space';
import {
  BRAND_SURFACES,
  NON_TEXT_CONTRAST,
  TEXT_CONTRAST,
  brandStylesheet,
  brandVariables,
  derivePalette,
} from './brand-palette';

const ratio = (a: string, b: string) => contrastRatio(parseHex(a)!, parseHex(b)!);
const lightness = (hex: string) => toOklch(parseHex(hex)!).l;
const hue = (hex: string) => toOklch(parseHex(hex)!).h;

describe('derivePalette', () => {
  it('has no palette without a valid #rrggbb colour', () => {
    expect(derivePalette(null)).toBeNull();
    expect(derivePalette('')).toBeNull();
    expect(derivePalette('#abc')).toBeNull();
    expect(derivePalette('url(x)')).toBeNull();
  });

  it('keeps the chosen colour as the accent, lowercase', () => {
    expect(derivePalette('#526ED3')?.accent).toBe('#526ed3');
  });

  it('puts white text on the accent when it passes, black otherwise', () => {
    const blue = derivePalette('#526ed3')!;
    expect(blue.onAccent).toBe('#ffffff');
    expect(blue.onAccentRatio).toBeCloseTo(4.64, 2);

    const yellow = derivePalette('#ffcc00')!;
    expect(yellow.onAccent).toBe('#000000');
    expect(yellow.onAccentRatio).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });

  it('keeps a variant that already passes, unadjusted', () => {
    const yellow = derivePalette('#ffcc00')!;
    expect(yellow.textOnDark).toEqual({
      color: '#ffcc00',
      ratio: ratio('#ffcc00', BRAND_SURFACES.dark),
      adjusted: false,
    });
    expect(yellow.lineOnDark.adjusted).toBe(false);
  });

  it('darkens the text variant for light surfaces until it reaches 4.5:1, keeping the hue', () => {
    // #526ed3 is 4.64:1 on white but 4.30:1 on Taiga's light base-alt.
    const blue = derivePalette('#526ed3')!;
    expect(blue.textOnLight.adjusted).toBe(true);
    expect(ratio(blue.textOnLight.color, BRAND_SURFACES.light)).toBeGreaterThanOrEqual(4.5);
    expect(blue.textOnLight.ratio).toBeLessThan(4.6);
    expect(lightness(blue.textOnLight.color)).toBeLessThan(lightness('#526ed3'));
    expect(hue(blue.textOnLight.color)).toBeCloseTo(hue('#526ed3'), 1);

    const yellow = derivePalette('#ffcc00')!;
    expect(yellow.textOnLight.adjusted).toBe(true);
    expect(yellow.textOnLight.ratio).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    expect(yellow.textOnLight.ratio).toBeLessThan(4.6);
  });

  it('lightens the text and line variants for the dark bar and theme', () => {
    const navy = derivePalette('#1a237e')!;
    expect(navy.textOnDark.adjusted).toBe(true);
    expect(navy.textOnDark.ratio).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    expect(ratio(navy.textOnDark.color, BRAND_SURFACES.dark)).toBe(navy.textOnDark.ratio);
    expect(lightness(navy.textOnDark.color)).toBeGreaterThan(lightness('#1a237e'));
    expect(navy.lineOnDark.adjusted).toBe(true);
    expect(navy.lineOnDark.ratio).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
    expect(navy.lineOnDark.ratio).toBeLessThan(3.1);
    expect(navy.textOnLight.adjusted).toBe(false);
  });

  it('makes hover lighter and pressed darker unless the text on the accent would fail', () => {
    const yellow = derivePalette('#ffcc00')!;
    expect(lightness(yellow.accentHover)).toBeGreaterThan(lightness(yellow.accent));
    expect(lightness(yellow.accentPressed)).toBeLessThan(lightness(yellow.accent));
    expect(ratio(yellow.onAccent, yellow.accentPressed)).toBeGreaterThanOrEqual(TEXT_CONTRAST);

    // White on a lighter #526ed3 would drop under 4.5:1: hover goes darker too.
    const blue = derivePalette('#526ed3')!;
    expect(lightness(blue.accentHover)).toBeLessThan(lightness(blue.accent));
    expect(lightness(blue.accentPressed)).toBeLessThan(lightness(blue.accentHover));
    expect(ratio(blue.onAccent, blue.accentHover)).toBeGreaterThan(blue.onAccentRatio);
  });

  it('goes the other way when there is no room left', () => {
    const black = derivePalette('#000000')!;
    expect(black.onAccent).toBe('#ffffff');
    expect(lightness(black.accentPressed)).toBeGreaterThan(lightness(black.accentHover));
    expect(ratio(black.onAccent, black.accentPressed)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });

  it('keeps link hover colours readable', () => {
    const blue = derivePalette('#526ed3')!;
    expect(ratio(blue.textHoverOnLight, BRAND_SURFACES.light)).toBeGreaterThan(
      blue.textOnLight.ratio,
    );
    expect(ratio(blue.textHoverOnDark, BRAND_SURFACES.dark)).toBeGreaterThan(blue.textOnDark.ratio);
  });
});

describe('brandVariables', () => {
  const palette = derivePalette('#1a237e')!;

  it('maps the light theme to the accent tokens and Taiga primary variables', () => {
    expect(brandVariables(palette, 'light')).toEqual({
      '--kn-accent': '#1a237e',
      '--kn-accent-text': palette.textOnLight.color,
      '--kn-accent-on': '#ffffff',
      '--tui-background-accent-1': '#1a237e',
      '--tui-background-accent-1-hover': palette.accentHover,
      '--tui-background-accent-1-pressed': palette.accentPressed,
      '--tui-text-primary-on-accent-1': '#ffffff',
      '--tui-text-action': palette.textOnLight.color,
      '--tui-text-action-hover': palette.textHoverOnLight,
    });
  });

  it('uses the dark variants and the underline in the dark theme', () => {
    const dark = brandVariables(palette, 'dark');
    expect(dark['--kn-accent-text']).toBe(palette.textOnDark.color);
    expect(dark['--tui-text-action']).toBe(palette.textOnDark.color);
    expect(dark['--tui-text-action-hover']).toBe(palette.textHoverOnDark);
    expect(dark['--kn-accent-line']).toBe(palette.lineOnDark.color);
    expect(dark['--kn-accent']).toBe('#1a237e');
  });
});

describe('brandStylesheet', () => {
  const css = brandStylesheet(derivePalette('#1a237e')!);

  it('declares the light rule on every themed element, then the dark rule', () => {
    const [light, dark] = css.split('\n');
    expect(light).toMatch(/^:root:not\(.*\), \[tuiTheme\]:not\(.*\) \{ --kn-accent: #1a237e;/);
    expect(dark).toMatch(/^\[tuiTheme='dark'\]:not\(.*\) \{ /);
    expect(dark).toContain('--kn-accent-line: ');
  });

  it('leaves the branding preview out', () => {
    expect(css).toContain(':not([data-kn-brand-preview], [data-kn-brand-preview] *)');
  });

  it('holds nothing but variable names and hex colours', () => {
    const values = [...css.matchAll(/: ([^;]+);/g)].map((match) => match[1]);
    expect(values.length).toBe(19);
    expect(values.every((value) => /^#[0-9a-f]{6}$/.test(value))).toBe(true);
  });
});
