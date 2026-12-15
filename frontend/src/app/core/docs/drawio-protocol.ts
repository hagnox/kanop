// SPDX-License-Identifier: AGPL-3.0-only
import { Language } from '../i18n/language';

/**
 * draw.io's embed mode (`embed=1&proto=json`): the editor runs in an iframe of the configured
 * origin and talks to the page through `postMessage` with JSON strings.
 * See https://www.drawio.com/doc/faq/embed-mode.
 */

/** Messages the editor sends; anything else is ignored. */
export type DrawioMessage =
  | { event: 'init' }
  | { event: 'load' }
  | { event: 'autosave' }
  | { event: 'save'; exit: boolean }
  | { event: 'export'; data: string }
  | { event: 'exit'; modified: boolean };

/** Messages sent to the editor. */
export type DrawioAction =
  | { action: 'load'; xml: string; autosave: 1; title: string }
  | { action: 'export'; format: 'xmlsvg'; spinKey: 'saving' }
  | { action: 'status'; message: string; modified: boolean };

/** The SVG an `xmlsvg` export answers, as a data URI. */
const SVG_DATA_URI = 'data:image/svg+xml;base64,';

/** The diagram XML a `.drawio.svg` carries in its root `content` attribute. */
const DIAGRAM_ROOTS = ['<mxfile', '<mxGraphModel'];

/**
 * The origin of the configured draw.io address, or null when draw.io is off or the address is not
 * an http(s) origin (the server already refuses anything else at startup).
 */
export function drawioOrigin(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

/** The editor's address: embed mode, JSON protocol, in the language and theme of Kanop. */
export function drawioEmbedUrl(origin: string, language: Language, dark: boolean): string {
  const url = new URL('/', origin);
  const params: Record<string, string> = {
    embed: '1',
    proto: 'json',
    spin: '1',
    libraries: '1',
    saveAndExit: '1',
    noExitBtn: '0',
    lang: language,
    ui: 'kennedy',
    dark: dark ? '1' : '0',
  };
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  return url.href;
}

/**
 * The message when it comes from the editor's own frame, at the configured origin, and has a
 * known shape; null otherwise. Another window or origin (a page in another tab, a script that
 * got a handle on this window) must never drive the save, so both checks are needed: the origin
 * alone accepts any other draw.io frame, the source alone accepts the frame once it navigated away.
 */
export function drawioMessage(
  event: MessageEvent,
  origin: string,
  frame: Window | null | undefined,
): DrawioMessage | null {
  if (!frame || event.source !== frame || event.origin !== origin) {
    return null;
  }
  if (typeof event.data !== 'string' || event.data.length === 0) {
    return null;
  }
  let message: unknown;
  try {
    message = JSON.parse(event.data);
  } catch {
    return null;
  }
  if (typeof message !== 'object' || message === null) {
    return null;
  }
  const data = message as Record<string, unknown>;
  switch (data['event']) {
    case 'init':
    case 'load':
    case 'autosave':
      return { event: data['event'] };
    case 'save':
      return { event: 'save', exit: data['exit'] === true };
    case 'export':
      return typeof data['data'] === 'string' ? { event: 'export', data: data['data'] } : null;
    case 'exit':
      return { event: 'exit', modified: data['modified'] === true };
    default:
      return null;
  }
}

/** Sends to the editor's frame, only to the configured origin (never `*`). */
export function postToDrawio(frame: Window, origin: string, action: DrawioAction): void {
  frame.postMessage(JSON.stringify(action), origin);
}

/**
 * The diagram XML of a stored `.drawio.svg` (its root `content` attribute), or null when the file
 * carries none. Parsed as an inert XML document: nothing in it runs or loads.
 */
export function diagramSource(svg: string): string | null {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = document.documentElement;
  if (root.localName !== 'svg' || document.getElementsByTagName('parsererror').length > 0) {
    return null;
  }
  const content = root.getAttribute('content')?.trim() ?? '';
  return DIAGRAM_ROOTS.some((start) => content.startsWith(start)) ? content : null;
}

/**
 * The SVG file of an `xmlsvg` export, or null when the answer is not a base64 SVG data URI. The
 * bytes are only uploaded: the server cleans the SVG and the page shows it through `<img>`.
 */
export function exportedSvg(data: string, maxBytes: number): Blob | null {
  if (!data.startsWith(SVG_DATA_URI)) {
    return null;
  }
  const base64 = data.slice(SVG_DATA_URI.length);
  // Four base64 characters per three bytes: refuse before decoding what could not be stored.
  if (base64.length > Math.ceil(maxBytes / 3) * 4 + 4) {
    return null;
  }
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  if (binary.length === 0 || binary.length > maxBytes) {
    return null;
  }
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: 'image/svg+xml' });
}
