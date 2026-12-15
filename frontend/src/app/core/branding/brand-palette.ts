// SPDX-License-Identifier: AGPL-3.0-only
import {
  Oklch,
  Rgb,
  contrastRatio,
  fromOklch,
  parseHex,
  toHex,
  toOklch,
} from '../color/color-space';

/** WCAG 2.1 AA: text (1.4.3) and non-text indicators such as an underline (1.4.11). */
export const TEXT_CONTRAST = 4.5;
export const NON_TEXT_CONTRAST = 3;

/**
 * Surfaces a derived colour is checked against, from Taiga's palette: the darkest light surface
 * that carries accent text (`base-alt`, the details panel; pages and cards are white, so a text
 * that passes here passes there), the lightest dark one (dark `elevation-2`, cards and the login
 * card; the dark page and the header bar are darker), and the always-dark header bar (dark
 * `elevation-1`) under the active tab underline.
 */
export const BRAND_SURFACES = {
  light: '#f6f6f6',
  dark: '#2f2f2f',
  bar: '#292929',
} as const;

const WHITE = '#ffffff';
const BLACK = '#000000';

/** OKLCH lightness steps of the hover and pressed states. */
const HOVER_STEP = 0.06;
const PRESSED_STEP = 0.12;
const TEXT_HOVER_STEP = 0.08;

/** A colour derived for one use, with its contrast against the surface it is checked on. */
export interface BrandVariant {
  readonly color: string;
  readonly ratio: number;
  /** The brand colour itself did not pass and its lightness was changed until it did. */
  readonly adjusted: boolean;
}

/** Every colour Kanop derives from the one brand colour an administrator chooses. */
export interface BrandPalette {
  /** The brand colour as chosen: buttons, badges, the project key. */
  readonly accent: string;
  readonly accentHover: string;
  readonly accentPressed: string;
  /** Text on the accent: white, else black when white does not pass. */
  readonly onAccent: typeof WHITE | typeof BLACK;
  readonly onAccentRatio: number;
  /** Links and the active tab as text, on light surfaces. */
  readonly textOnLight: BrandVariant;
  readonly textHoverOnLight: string;
  /** Links and the active tab as text, on the header bar and the dark theme. */
  readonly textOnDark: BrandVariant;
  readonly textHoverOnDark: string;
  /** Active tab underline on the header bar. */
  readonly lineOnDark: BrandVariant;
}

export type BrandTheme = 'light' | 'dark';

/**
 * Derives the palette of a `#rrggbb` brand colour (null for anything else). The accent is kept as
 * chosen; each text or line variant keeps the accent when it reaches its contrast, else its
 * OKLCH lightness is moved away from its surface (hue kept, chroma reduced only to stay in sRGB)
 * to the closest value that passes.
 */
export function derivePalette(hex: string | null): BrandPalette | null {
  const accent = hex ? parseHex(hex) : null;
  if (!accent) {
    return null;
  }
  const lch = toOklch(accent);
  const onAccent = contrastRatio(parseHex(WHITE)!, accent) >= TEXT_CONTRAST ? WHITE : BLACK;
  const text = parseHex(onAccent)!;
  const readable = (rgb: Rgb) => contrastRatio(rgb, text) >= TEXT_CONTRAST;
  const textOnLight = variant(accent, BRAND_SURFACES.light, TEXT_CONTRAST, -1);
  const textOnDark = variant(accent, BRAND_SURFACES.dark, TEXT_CONTRAST, 1);
  return {
    accent: toHex(accent),
    // Lighter on hover and darker when pressed, as Taiga's own palette, unless the text on the
    // accent would drop under 4.5:1 there.
    accentHover: moved(lch, HOVER_STEP, readable),
    accentPressed: moved(lch, -PRESSED_STEP, readable),
    onAccent,
    onAccentRatio: contrastRatio(text, accent),
    textOnLight,
    textHoverOnLight: moved(toOklch(parseHex(textOnLight.color)!), -TEXT_HOVER_STEP),
    textOnDark,
    textHoverOnDark: moved(toOklch(parseHex(textOnDark.color)!), TEXT_HOVER_STEP),
    lineOnDark: variant(accent, BRAND_SURFACES.bar, NON_TEXT_CONTRAST, 1),
  };
}

/**
 * The CSS variables of a palette for one theme: Kanop's accent tokens (`styles.scss`) and the
 * Taiga primary variables they stand for.
 */
export function brandVariables(palette: BrandPalette, theme: BrandTheme): Record<string, string> {
  const dark = theme === 'dark';
  return {
    '--kn-accent': palette.accent,
    '--kn-accent-text': dark ? palette.textOnDark.color : palette.textOnLight.color,
    '--kn-accent-on': palette.onAccent,
    ...(dark ? { '--kn-accent-line': palette.lineOnDark.color } : {}),
    '--tui-background-accent-1': palette.accent,
    '--tui-background-accent-1-hover': palette.accentHover,
    '--tui-background-accent-1-pressed': palette.accentPressed,
    '--tui-text-primary-on-accent-1': palette.onAccent,
    '--tui-text-action': dark ? palette.textOnDark.color : palette.textOnLight.color,
    '--tui-text-action-hover': dark ? palette.textHoverOnDark : palette.textHoverOnLight,
  };
}

/** Marks the branding page preview, which applies its own (unsaved) palette. */
export const BRAND_PREVIEW_ATTRIBUTE = 'data-kn-brand-preview';

/**
 * Style sheet applying a palette to the app, in both themes. Declared on every themed element like
 * the accent tokens of `styles.scss` (an element with `tuiTheme` re-declares Taiga's palette), the
 * dark rule last so it wins on dark elements; the branding preview is left out. Built from
 * `derivePalette` output only (`#rrggbb` values), never from user text.
 */
export function brandStylesheet(palette: BrandPalette): string {
  const outside = `:not([${BRAND_PREVIEW_ATTRIBUTE}], [${BRAND_PREVIEW_ATTRIBUTE}] *)`;
  const block = (theme: BrandTheme) =>
    Object.entries(brandVariables(palette, theme))
      .map(([name, value]) => `${name}: ${value};`)
      .join(' ');
  return [
    `:root${outside}, [tuiTheme]${outside} { ${block('light')} }`,
    `[tuiTheme='dark']${outside} { ${block('dark')} }`,
  ].join('\n');
}

/** Lightness moved by `delta`, or by `-delta` when that leaves 0..1 or `keep` refuses it. */
function moved(color: Oklch, delta: number, keep: (rgb: Rgb) => boolean = () => true): string {
  const at = (l: number) => fromOklch({ ...color, l });
  const l = color.l + delta;
  return toHex(l >= 0 && l <= 1 && keep(at(l)) ? at(l) : at(color.l - delta));
}

/**
 * The accent when it reaches `target` on `surface`, else the closest lightness towards black
 * (`direction` -1) or white (1) that does; black and white always pass on Kanop's surfaces.
 */
function variant(accent: Rgb, surface: string, target: number, direction: -1 | 1): BrandVariant {
  const background = parseHex(surface)!;
  const ratio = contrastRatio(accent, background);
  if (ratio >= target) {
    return { color: toHex(accent), ratio, adjusted: false };
  }
  const lch = toOklch(accent);
  const at = (l: number) => parseHex(toHex(fromOklch({ ...lch, l })))!;
  let failing = lch.l;
  let passing = direction < 0 ? 0 : 1;
  for (let step = 0; step < 32; step++) {
    const middle = (failing + passing) / 2;
    if (contrastRatio(at(middle), background) >= target) {
      passing = middle;
    } else {
      failing = middle;
    }
  }
  const color = at(passing);
  return { color: toHex(color), ratio: contrastRatio(color, background), adjusted: true };
}
