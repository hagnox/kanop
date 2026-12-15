// SPDX-License-Identifier: AGPL-3.0-only
import DOMPurify, { Config } from 'dompurify';
import MarkdownIt, { StateCore, Token } from 'markdown-it';
import { appUrl } from '../../core/app-url';
import {
  MERMAID_MAX_DIAGRAMS,
  MermaidFailure,
  MermaidResult,
} from '../../core/docs/mermaid-renderer';
import { DocReference } from '../../model/doc';

/** Heading ids are prefixed: an id equal to a global name (`location`, `top`) would shadow it on `window`. */
export const HEADING_ID_PREFIX = 'kn-md-';

export const REFERENCE_CLASS = 'kn-md-ref';

/** Relative links of the source: paths of the application, followed by the router. */
export const APP_LINK_CLASS = 'kn-md-app';

/** Drawn diagram: a scroll container holding the image at its own size. */
export const DIAGRAM_CLASS = 'kn-md-diagram';

/** Empty element before the source of a diagram that could not be drawn: the view fills it. */
export const DIAGRAM_NOTICE_CLASS = 'kn-md-diagram-notice';

/** Second class of a diagram notice, `kn-md-diagram-notice-<failure>`, saying why it is not drawn. */
export function diagramFailureClass(failure: MermaidFailure['failure']): string {
  return `${DIAGRAM_NOTICE_CLASS}-${failure}`;
}

export interface MarkdownRenderOptions {
  /** Items cited in the source that the reader can open; other references stay plain text. */
  readonly references: readonly DocReference[];
  /** The href of a reference link. */
  readonly referenceHref: (reference: DocReference) => string;
  /** The URL of an attachment named `attachment:<id>`; null leaves such links and images out. */
  readonly attachmentUrl: ((id: number) => string) | null;
  /** Attachments that are draw.io diagrams: shown on their own light canvas. */
  readonly drawings?: ReadonlySet<number>;
  /**
   * Image URL per mermaid source, or why the renderer could not draw it (its code under a
   * `DIAGRAM_NOTICE_CLASS` element); a fence not in the map is shown as code.
   */
  readonly diagrams: ReadonlyMap<string, MermaidResult>;
  /** Alternative text of a rendered diagram, from its mermaid source. */
  readonly diagramAlt: (source: string) => string;
  /** Stands for an image that cannot be shown (deleted attachment, outside image), from its label. */
  readonly imageMissing: (label: string) => string;
}

/** A draw.io diagram attached to the page. */
export const DRAWING_CLASS = 'kn-md-drawing';

/**
 * A drawn (or failed) mermaid diagram, with a second class `kn-md-fence-<n>` giving its index in
 * `mermaidFences`. Classes, as both sanitisers drop `data-` attributes from the bound HTML.
 */
export const FENCE_CLASS = 'kn-md-fence';

/** A draw.io diagram, with a second class `kn-md-attachment-<id>` naming its attachment. */
export const ATTACHMENT_CLASS = 'kn-md-attachment';

/** The number of the `<prefix>-<n>` class of an element marked with `prefix`, else NaN. */
export function markedNumber(element: Element, prefix: string): number {
  const marked = [...element.classList].find((name) => name.startsWith(`${prefix}-`));
  return marked ? Number(marked.slice(prefix.length + 1)) : NaN;
}

/** A mermaid fence of a document: its source and the lines it spans, `end` excluded. */
export interface MermaidFence {
  readonly content: string;
  readonly start: number;
  readonly end: number;
  /** Its place among the page's mermaid fences, from 0. */
  readonly index: number;
}

/** Stands for an image that is not shown, with its label. */
export const IMAGE_MISSING_CLASS = 'kn-md-image-missing';

/** Scroll container around a table, so the table keeps its own semantics. */
export const TABLE_CLASS = 'kn-md-table';

/**
 * A `#` heading outside lists and quotes: the only kind that starts a section the server can
 * edit on its own. Setext headings and nested ones still get an anchor, but no section.
 */
export const SECTION_HEADING_CLASS = 'kn-md-section';

/** Diagram kinds named in the alternative text; other mermaid types get the generic name. */
export const DIAGRAM_KINDS = [
  'flowchart',
  'sequence',
  'class',
  'state',
  'entity',
  'gantt',
  'pie',
  'journey',
  'git',
  'mindmap',
  'timeline',
] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];

const KIND_KEYWORDS: Record<string, DiagramKind> = {
  graph: 'flowchart',
  flowchart: 'flowchart',
  'flowchart-elk': 'flowchart',
  sequencediagram: 'sequence',
  classdiagram: 'class',
  'classdiagram-v2': 'class',
  statediagram: 'state',
  'statediagram-v2': 'state',
  erdiagram: 'entity',
  gantt: 'gantt',
  pie: 'pie',
  journey: 'journey',
  gitgraph: 'git',
  mindmap: 'mindmap',
  timeline: 'timeline',
};

/**
 * The accessible title and description a mermaid source gives itself (`accTitle: ...`,
 * `accDescr: ...` on one line), joined; null when it has neither.
 */
export function diagramTitle(source: string): string | null {
  const title = /^\s*accTitle\s*:\s*(.+?)\s*$/m.exec(source)?.[1];
  const description = /^\s*accDescr\s*:\s*(.+?)\s*$/m.exec(source)?.[1];
  const parts = [title, description].filter((part): part is string => !!part);
  return parts.length === 0 ? null : parts.join('. ');
}

/** The kind of a mermaid source from its first keyword (after front matter and comments). */
export function diagramKind(source: string): DiagramKind | null {
  const lines = source.split(/\r?\n/);
  let index = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
    index = end < 0 ? lines.length : end + 1;
  }
  for (const line of lines.slice(index)) {
    const text = line.trim();
    if (text === '' || text.startsWith('%%')) {
      continue;
    }
    return KIND_KEYWORDS[text.split(/[\s;]/)[0].toLowerCase()] ?? null;
  }
  return null;
}

const EXTERNAL = /^(?:https?|mailto):/i;
const HTTP = /^https?:/i;
const ATTACHMENT = /^attachment:([1-9]\d{0,17})$/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
// Browsers read `//host`, `\\host` and mixes of both slashes as another host.
const OTHER_HOST = /^[/\\]{2}/;
const ALIGN = /^text-align:(left|right|center)$/;

const PURIFY: Config = {
  USE_PROFILES: { html: true },
  ADD_ATTR: ['target'],
  FORBID_ATTR: ['style'],
  // Relative URLs, http(s), mailto, and blob: for the diagrams this renderer inserts itself:
  // links written in the source never reach here with another scheme (see `validateLink`).
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i,
};

const purifier = DOMPurify(window);
const md = createMarkdownIt();

/** Sanitised HTML of a Markdown source, ready for an `[innerHTML]` binding. */
export function renderMarkdown(source: string, options: MarkdownRenderOptions): string {
  return purifier.sanitize(md.render(source, { options }), PURIFY);
}

/** The distinct mermaid fence sources of a document, in order, at most `MERMAID_MAX_DIAGRAMS`. */
export function mermaidSources(source: string): string[] {
  const found = new Set<string>();
  for (const token of md.parse(source, {})) {
    if (token.type === 'fence' && isMermaid(token) && found.size < MERMAID_MAX_DIAGRAMS) {
      found.add(token.content);
    }
  }
  return [...found];
}

/** The source line (from 0) where each heading of a document starts, in the order they render. */
export function headingLines(source: string): number[] {
  return md
    .parse(source, {})
    .filter((token) => token.type === 'heading_open' && token.map)
    .map((token) => token.map![0]);
}

/** Every mermaid fence of a document, in order, with the lines it spans in the source. */
export function mermaidFences(source: string): MermaidFence[] {
  return md
    .parse(source, {})
    .filter((token) => token.type === 'fence' && isMermaid(token) && token.map)
    .map((token, index) => ({
      content: token.content,
      start: token.map![0],
      end: token.map![1],
      index,
    }));
}

/** The anchor of a heading text, GitHub style (lower case, letters, digits and dashes). */
export function headingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

/** Unique heading ids of a document, in order: a repeated slug gets `-1`, `-2`... */
export function headingIds(texts: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return texts.map((text) => {
    const slug = headingSlug(text) || 'section';
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return HEADING_ID_PREFIX + (count === 0 ? slug : `${slug}-${count}`);
  });
}

function createMarkdownIt(): MarkdownIt {
  const it = new MarkdownIt({ html: false, linkify: true, typographer: false });
  it.validateLink = (url) => {
    const trimmed = url.trim();
    return (
      EXTERNAL.test(trimmed) ||
      ATTACHMENT.test(trimmed) ||
      (!ANY_SCHEME.test(trimmed) && !OTHER_HOST.test(trimmed))
    );
  };
  it.core.ruler.push('kn_references', linkReferences);
  it.core.ruler.push('kn_table_align', alignByClass);
  const rules = it.renderer.rules;
  rules['link_open'] = (tokens, idx, opts, env: Env, self) => {
    const token = tokens[idx];
    const href = token.attrGet('href') ?? '';
    const attachment = ATTACHMENT.exec(href);
    if (attachment) {
      const url = env.options.attachmentUrl?.(Number(attachment[1]));
      if (url) {
        token.attrSet('href', url);
      } else {
        token.attrs = (token.attrs ?? []).filter(([name]) => name !== 'href');
      }
    } else if (HTTP.test(href)) {
      token.attrSet('target', '_blank');
      token.attrSet('rel', 'noopener noreferrer nofollow');
    } else if (!EXTERNAL.test(href) && !href.startsWith('#') && !token.attrGet('class')) {
      token.attrSet('href', appUrl(href));
      token.attrSet('class', APP_LINK_CLASS);
    }
    return self.renderToken(tokens, idx, opts);
  };
  rules['image'] = (tokens, idx, opts, env: Env, self) => {
    const token = tokens[idx];
    const alt = self.renderInlineAsText(token.children ?? [], opts, env);
    const attachment = ATTACHMENT.exec(token.attrGet('src') ?? '');
    const url = attachment ? env.options.attachmentUrl?.(Number(attachment[1])) : null;
    // Only attachments are shown: an outside image would leak the reader's address to its host.
    if (url) {
      const drawing = env.options.drawings?.has(Number(attachment![1]));
      const css = drawing
        ? ` class="${DRAWING_CLASS} ${ATTACHMENT_CLASS} ${ATTACHMENT_CLASS}-${attachment![1]}"`
        : '';
      return `<img${css} src="${it.utils.escapeHtml(url)}" alt="${it.utils.escapeHtml(alt)}">`;
    }
    const text = env.options.imageMissing(alt);
    return `<span class="${IMAGE_MISSING_CLASS}">${it.utils.escapeHtml(text)}</span>`;
  };
  rules['heading_open'] = (tokens, idx, opts, _env, self) => {
    const token = tokens[idx];
    if (token.level === 0 && token.markup.startsWith('#')) {
      token.attrJoin('class', SECTION_HEADING_CLASS);
    }
    return self.renderToken(tokens, idx, opts);
  };
  rules['table_open'] = (tokens, idx, opts, _env, self) =>
    `<div class="${TABLE_CLASS}">${self.renderToken(tokens, idx, opts)}`;
  rules['table_close'] = (tokens, idx, opts, _env, self) =>
    `${self.renderToken(tokens, idx, opts)}</div>`;
  const fence = rules['fence']!;
  rules['fence'] = (tokens, idx, opts, env: Env, self) => {
    const token = tokens[idx];
    const result = isMermaid(token) ? env.options.diagrams.get(token.content) : undefined;
    // Counted as `mermaidFences` counts them: the mermaid fences before this one.
    const index = tokens.slice(0, idx).filter((it) => it.type === 'fence' && isMermaid(it)).length;
    const marker = `${FENCE_CLASS} ${FENCE_CLASS}-${index}`;
    if (typeof result === 'object') {
      const code = fence(tokens, idx, opts, env, self);
      const notice = `${DIAGRAM_NOTICE_CLASS} ${diagramFailureClass(result.failure)}`;
      return `<div class="kn-md-diagram-failed ${marker}"><div class="${notice}"></div>${code}</div>\n`;
    }
    if (!result) {
      return fence(tokens, idx, opts, env, self);
    }
    const url = result;
    const alt = it.utils.escapeHtml(env.options.diagramAlt(token.content));
    return `<figure class="${DIAGRAM_CLASS} ${marker}"><img src="${it.utils.escapeHtml(url)}" alt="${alt}"></figure>\n`;
  };
  return it;
}

interface Env {
  options: MarkdownRenderOptions;
}

function isMermaid(token: Token): boolean {
  return token.info.trim().split(/\s+/)[0].toLowerCase() === 'mermaid';
}

/** Known references in text (outside code and links) become links to the item. */
function linkReferences(state: StateCore): void {
  const options = (state.env as Partial<Env>).options;
  if (!options) {
    return;
  }
  const byText = new Map(
    options.references.filter((ref) => ref.reference !== '').map((ref) => [ref.reference, ref]),
  );
  if (byText.size === 0) {
    return;
  }
  const alternatives = [...byText.keys()]
    .sort((a, b) => b.length - a.length)
    .map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_-])(${alternatives.join('|')})(?![\\p{L}\\p{N}_])`,
    'gu',
  );
  for (const block of state.tokens) {
    if (block.type !== 'inline' || !block.children) {
      continue;
    }
    let linkDepth = 0;
    const children: Token[] = [];
    for (const child of block.children) {
      if (child.type === 'link_open') linkDepth++;
      if (child.type === 'link_close') linkDepth--;
      if (child.type !== 'text' || linkDepth > 0) {
        children.push(child);
        continue;
      }
      children.push(...splitReferences(state, child, pattern, byText, options));
    }
    block.children = children;
  }
}

function splitReferences(
  state: StateCore,
  text: Token,
  pattern: RegExp,
  byText: ReadonlyMap<string, DocReference>,
  options: MarkdownRenderOptions,
): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const match of text.content.matchAll(pattern)) {
    const reference = byText.get(match[0])!;
    if (match.index > last) {
      tokens.push(textToken(state, text.content.slice(last, match.index), text.level));
    }
    const open = new state.Token('link_open', 'a', 1);
    open.attrs = [
      ['href', options.referenceHref(reference)],
      ['title', reference.name],
      ['class', REFERENCE_CLASS],
    ];
    open.level = text.level;
    tokens.push(open, textToken(state, match[0], text.level + 1));
    const close = new state.Token('link_close', 'a', -1);
    close.level = text.level;
    tokens.push(close);
    last = match.index + match[0].length;
  }
  if (last === 0) {
    return [text];
  }
  if (last < text.content.length) {
    tokens.push(textToken(state, text.content.slice(last), text.level));
  }
  return tokens;
}

function textToken(state: StateCore, content: string, level: number): Token {
  const token = new state.Token('text', '', 0);
  token.content = content;
  token.level = level;
  return token;
}

/** Column alignment as a class: the `style` markdown-it writes is removed by both sanitisers. */
function alignByClass(state: StateCore): void {
  for (const token of state.tokens) {
    const style = token.attrGet('style');
    if ((token.type === 'th_open' || token.type === 'td_open') && style !== null) {
      token.attrs = (token.attrs ?? []).filter(([name]) => name !== 'style');
      const align = ALIGN.exec(style);
      if (align) {
        token.attrSet('class', `kn-md-align-${align[1]}`);
      }
    }
  }
}
