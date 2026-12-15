// SPDX-License-Identifier: AGPL-3.0-only
/** What the editor's toolbar does to the Markdown source. */
export type MarkdownAction =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'bulletList'
  | 'numberedList'
  | 'link'
  | 'code'
  | 'table'
  | 'mermaid';

/** Replace `[start, end)` of the source by `text`, then select `[selectionStart, selectionEnd)`. */
export interface TextEdit {
  start: number;
  end: number;
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Words put in the source when there is no selection, already translated. */
export interface MarkdownPlaceholders {
  text: string;
  heading: string;
  item: string;
  code: string;
  url: string;
  column: string;
  cell: string;
}

const HEADING = /^(#{1,6}) /;
const BULLET = /^[-*+] /;
const NUMBERED = /^\d+\. /;
const MAX_HEADING_LEVEL = 3;

/**
 * The edit of one toolbar action on `source` with the selection `[start, end)`. Inline marks wrap
 * the selection (or unwrap it when it is already marked), line marks apply to every selected
 * line, blocks go on lines of their own.
 */
export function markdownEdit(
  action: MarkdownAction,
  source: string,
  start: number,
  end: number,
  words: MarkdownPlaceholders,
): TextEdit {
  switch (action) {
    case 'bold':
      return wrap(source, start, end, '**', words.text);
    case 'italic':
      return wrap(source, start, end, '_', words.text);
    case 'code':
      return source.slice(start, end).includes('\n')
        ? block(source, start, end, '```\n' + source.slice(start, end) + '\n```', 4, end - start)
        : wrap(source, start, end, '`', words.code);
    case 'link':
      return link(source, start, end, words);
    case 'heading':
      return lines(source, start, end, words.heading, (line) => {
        const level = HEADING.exec(line)?.[1].length ?? 0;
        const bare = line.replace(HEADING, '');
        const next = level === 0 ? 2 : level >= MAX_HEADING_LEVEL ? 0 : level + 1;
        return next === 0 ? bare : `${'#'.repeat(next)} ${bare}`;
      });
    case 'bulletList':
      return list(source, start, end, words.item, BULLET, () => '- ');
    case 'numberedList':
      return list(source, start, end, words.item, NUMBERED, (i) => `${i + 1}. `);
    case 'table': {
      const header = `| ${words.column} 1 | ${words.column} 2 |`;
      const table = `${header}\n| --- | --- |\n| ${words.cell} | ${words.cell} |`;
      return block(source, start, end, table, 2, words.column.length + 2);
    }
    case 'mermaid': {
      const diagram = '```mermaid\nflowchart LR\n  A --> B\n```';
      return block(source, start, end, diagram, 11, 'flowchart LR\n  A --> B'.length);
    }
  }
}

/** Puts `text` at the cursor (replacing the selection), with a space against a word on each side. */
export function insertInline(source: string, start: number, end: number, text: string): TextEdit {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  if (source.slice(lineStart, start).trimStart().startsWith('```')) {
    // On a fence line the text would become the fence's language, or break the closing fence.
    const lineEnd = source.indexOf('\n', end);
    const at = lineEnd === -1 ? source.length : lineEnd;
    const caret = at + 1 + text.length;
    return { start: at, end: at, text: `\n${text}`, selectionStart: caret, selectionEnd: caret };
  }
  const before = start > 0 && !/\s/.test(source[start - 1]) ? ' ' : '';
  const after = end < source.length && !/\s/.test(source[end]) ? ' ' : '';
  const inserted = before + text + after;
  const caret = start + before.length + text.length;
  return { start, end, text: inserted, selectionStart: caret, selectionEnd: caret };
}

/** Puts text on lines of its own, with blank lines around it: a diagram's image is a block. */
export function insertBlock(source: string, start: number, end: number, text: string): TextEdit {
  return block(source, start, end, text, text.length, 0);
}

function wrap(source: string, start: number, end: number, mark: string, word: string): TextEdit {
  const n = mark.length;
  if (source.slice(start - n, start) === mark && source.slice(end, end + n) === mark) {
    const selected = source.slice(start, end);
    return {
      start: start - n,
      end: end + n,
      text: selected,
      selectionStart: start - n,
      selectionEnd: end - n,
    };
  }
  const selected = source.slice(start, end) || word;
  return {
    start,
    end,
    text: mark + selected + mark,
    selectionStart: start + n,
    selectionEnd: start + n + selected.length,
  };
}

function link(source: string, start: number, end: number, words: MarkdownPlaceholders): TextEdit {
  const label = source.slice(start, end);
  const text = `[${label || words.text}](${words.url})`;
  // With a label the address is what is left to type; without one, the label.
  const selectionStart = label ? start + label.length + 3 : start + 1;
  const selectionEnd = label
    ? selectionStart + words.url.length
    : selectionStart + words.text.length;
  return { start, end, text, selectionStart, selectionEnd };
}

/** The selection widened to whole lines. */
function lineRange(source: string, start: number, end: number): [number, number] {
  const from = source.lastIndexOf('\n', start - 1) + 1;
  // A selection ending just after a line break does not take the next line.
  const last = end > start && source[end - 1] === '\n' ? end - 1 : end;
  const next = source.indexOf('\n', last);
  return [from, next === -1 ? source.length : next];
}

function lines(
  source: string,
  start: number,
  end: number,
  word: string,
  change: (line: string, index: number, all: string[]) => string,
): TextEdit {
  const [from, to] = lineRange(source, start, end);
  const original = source.slice(from, to);
  const all = (original === '' ? word : original).split('\n');
  const text = all.map((line, i) => change(line, i, all)).join('\n');
  if (all.length === 1) {
    const content = text.replace(HEADING, '').replace(BULLET, '').replace(NUMBERED, '');
    const offset = text.length - content.length;
    return {
      start: from,
      end: to,
      text,
      selectionStart: from + offset,
      selectionEnd: from + text.length,
    };
  }
  return { start: from, end: to, text, selectionStart: from, selectionEnd: from + text.length };
}

function list(
  source: string,
  start: number,
  end: number,
  word: string,
  marker: RegExp,
  prefix: (index: number) => string,
): TextEdit {
  return lines(source, start, end, word, (line, i, all) => {
    const marked = all.every((item) => marker.test(item));
    if (marked) {
      return line.replace(marker, '');
    }
    const bare = line.replace(BULLET, '').replace(NUMBERED, '');
    return prefix(i) + bare;
  });
}

/**
 * A block on lines of its own, a blank line away from the text around it; the selection is
 * `[offset, offset + length)` inside the block.
 */
function block(
  source: string,
  start: number,
  end: number,
  content: string,
  offset: number,
  length: number,
): TextEdit {
  const head = source.slice(0, start);
  const tail = source.slice(end);
  const before = head === '' || head.endsWith('\n\n') ? '' : head.endsWith('\n') ? '\n' : '\n\n';
  const after =
    tail === '' ? '\n' : tail.startsWith('\n\n') ? '' : tail.startsWith('\n') ? '\n' : '\n\n';
  const text = before + content + after;
  const selectionStart = start + before.length + offset;
  return { start, end, text, selectionStart, selectionEnd: selectionStart + length };
}
