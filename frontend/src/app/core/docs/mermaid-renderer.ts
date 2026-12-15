// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import type { DOMPurify } from 'dompurify';
import type { MermaidConfig } from 'mermaid';
import { MermaidFrame, MermaidTimeout, MermaidUnavailable } from './mermaid-frame';

export type MermaidTheme = 'light' | 'dark';

/**
 * Why a diagram is shown as its source: it does not parse, it took too long to draw, or the
 * renderer could not run.
 */
export interface MermaidFailure {
  readonly failure: 'invalid' | 'timeout' | 'unavailable';
}

/** A `blob:` URL of the drawn diagram, or why there is none. */
export type MermaidResult = string | MermaidFailure;

export const MERMAID_INVALID: MermaidFailure = { failure: 'invalid' };
export const MERMAID_TIMEOUT: MermaidFailure = { failure: 'timeout' };
export const MERMAID_UNAVAILABLE: MermaidFailure = { failure: 'unavailable' };

/** Diagrams rendered on one page at most; the next ones stay as code. */
export const MERMAID_MAX_DIAGRAMS = 50;

const CACHE_SIZE = 2 * MERMAID_MAX_DIAGRAMS;

// Keys a `%%{init}%%` directive in the diagram source may not override: mermaid's own list,
// plus HTML labels (foreignObject) and the theme, which follows the application.
const LOCKED_KEYS = [
  'secure',
  'securityLevel',
  'startOnLoad',
  'maxTextSize',
  'suppressErrorRendering',
  'maxEdges',
  'htmlLabels',
  'theme',
  'darkMode',
  'themeCSS',
];

/**
 * Renders ```mermaid blocks to images. Each call resolves to a `blob:` URL of a sanitised SVG, or
 * a failure when the source does not parse or takes too long to draw (the caller then shows the
 * source). mermaid itself runs in a sandboxed frame (`MermaidFrame`). URLs are owned and cached by
 * this service: callers must not revoke them.
 */
@Service()
export class MermaidRenderer {
  private readonly frame = inject(MermaidFrame);
  private purify?: Promise<DOMPurify>;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly urls = new Map<string, string>();
  private drawing = 0;

  render(source: string, theme: MermaidTheme): Promise<MermaidResult> {
    const key = `${theme}\n${source}`;
    const cached = this.urls.get(key);
    if (cached) {
      this.urls.delete(key);
      this.urls.set(key, cached);
      return Promise.resolve(cached);
    }
    // mermaid keeps one global configuration: renders run one at a time so a theme never leaks
    // into another diagram, and each one's time limit counts only its own drawing.
    this.drawing++;
    const result = this.queue
      .then(() => this.draw(source, theme, key))
      .finally(() => {
        // The frame does not outlive the diagrams it was opened for.
        if (--this.drawing === 0) {
          this.frame.release();
        }
      });
    this.queue = result;
    return result;
  }

  private async draw(source: string, theme: MermaidTheme, key: string): Promise<MermaidResult> {
    const cached = this.urls.get(key);
    if (cached) {
      return cached;
    }
    try {
      const [svg, purify] = await Promise.all([
        this.frame.draw(source, mermaidConfig(theme)),
        this.loadPurify(),
      ]);
      const image = svg === null ? null : sanitize(purify, svg);
      return image ? this.remember(key, image) : MERMAID_INVALID;
    } catch (error) {
      if (error instanceof MermaidTimeout) {
        return MERMAID_TIMEOUT;
      }
      return error instanceof MermaidUnavailable ? MERMAID_UNAVAILABLE : MERMAID_INVALID;
    }
  }

  // Loaded on the first diagram only, so a page without one never downloads it.
  private loadPurify(): Promise<DOMPurify> {
    this.purify ??= import('dompurify').then((purify) => purify.default);
    return this.purify;
  }

  private remember(key: string, svg: string): string {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    this.urls.set(key, url);
    if (this.urls.size > CACHE_SIZE) {
      const [oldest, oldUrl] = this.urls.entries().next().value!;
      this.urls.delete(oldest);
      URL.revokeObjectURL(oldUrl);
    }
    return url;
  }
}

/**
 * A system font: the image cannot load the application's web font, and mermaid sizes its boxes
 * with the font it is given, measured in the page.
 */
export const MERMAID_FONT =
  "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif";

/**
 * The light theme on mermaid's `base` theme, in opaque equivalents of Taiga's light tokens on a
 * white page (mermaid derives its other colours from these, so they cannot be translucent):
 * neutral nodes, info-pale secondary shapes, labels on the page colour instead of a grey box.
 */
export const MERMAID_LIGHT_VARIABLES = {
  background: '#ffffff',
  fontFamily: MERMAID_FONT,
  primaryColor: '#f5f5f5',
  primaryBorderColor: '#9fa1ae',
  primaryTextColor: '#1b1f3b',
  textColor: '#1b1f3b',
  lineColor: '#5f6276',
  secondaryColor: '#eef6fe',
  tertiaryColor: '#f6f6f6',
  edgeLabelBackground: '#ffffff',
  clusterBkg: '#f6f6f6',
  clusterBorder: '#d6d6d6',
  noteBkgColor: '#eef6fe',
  noteBorderColor: '#70b6f6',
  noteTextColor: '#1b1f3b',
};

/** mermaid's dark theme, with edge labels on Taiga's dark page colour instead of a grey box. */
const MERMAID_DARK_VARIABLES = { fontFamily: MERMAID_FONT, edgeLabelBackground: '#222222' };

/** Sent with each diagram: the theme changes, and a new frame starts from mermaid's defaults. */
export function mermaidConfig(theme: MermaidTheme): MermaidConfig {
  const dark = theme === 'dark';
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    suppressErrorRendering: true,
    theme: dark ? 'dark' : 'base',
    darkMode: dark,
    fontFamily: MERMAID_FONT,
    themeVariables: dark ? MERMAID_DARK_VARIABLES : MERMAID_LIGHT_VARIABLES,
    secure: LOCKED_KEYS,
  };
}

/**
 * Purifies the SVG and serialises it as XML: an SVG image must be well-formed XML, and the HTML
 * serialiser DOMPurify uses by default writes entities such as `&nbsp;` that XML rejects.
 */
function sanitize(purify: DOMPurify, svg: string): string | null {
  const fragment = purify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    RETURN_DOM_FRAGMENT: true,
  });
  const root = fragment.firstElementChild;
  if (!(root instanceof SVGSVGElement)) {
    return null;
  }
  setIntrinsicSize(root);
  return new XMLSerializer().serializeToString(root);
}

/**
 * mermaid sizes its SVG with `width="100%"` and a max-width style, which gives an `<img>` no
 * intrinsic size (it falls back to 300 x 150). The viewBox gives the drawn size.
 */
function setIntrinsicSize(root: SVGSVGElement): void {
  const box = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) {
    return;
  }
  root.setAttribute('width', String(Math.ceil(box[2])));
  root.setAttribute('height', String(Math.ceil(box[3])));
  root.style.removeProperty('max-width');
}
