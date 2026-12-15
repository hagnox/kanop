// SPDX-License-Identifier: AGPL-3.0-only
import {
  MarkdownAction,
  MarkdownPlaceholders,
  TextEdit,
  insertBlock,
  insertInline,
  markdownEdit,
} from './markdown-edit';

const WORDS: MarkdownPlaceholders = {
  text: 'text',
  heading: 'Heading',
  item: 'Item',
  code: 'code',
  url: 'https://',
  column: 'Column',
  cell: 'Cell',
};

/** Applies the edit; `[` and `]` in the source mark the selection, in the result the new one. */
function run(action: MarkdownAction, marked: string): string {
  const start = marked.indexOf('[');
  const end = marked.indexOf(']') - 1;
  const source = marked.replace('[', '').replace(']', '');
  return show(source, markdownEdit(action, source, start, end, WORDS));
}

function show(source: string, edit: TextEdit): string {
  const result = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  return (
    result.slice(0, edit.selectionStart) +
    '[' +
    result.slice(edit.selectionStart, edit.selectionEnd) +
    ']' +
    result.slice(edit.selectionEnd)
  );
}

describe('markdownEdit', () => {
  it('wraps the selection in bold and italic marks, and unwraps marked text', () => {
    expect(run('bold', 'a [word] here')).toBe('a **[word]** here');
    expect(run('bold', 'a **[word]** here')).toBe('a [word] here');
    expect(run('italic', 'a [word]')).toBe('a _[word]_');
  });

  it('puts a selected placeholder when nothing is selected', () => {
    expect(run('bold', 'a []')).toBe('a **[text]**');
    expect(run('code', '[]')).toBe('`[code]`');
  });

  it('makes a fenced block of a selection over several lines', () => {
    expect(run('code', 'x\n[a\nb]')).toBe('x\n\n```\n[a\nb]\n```\n');
  });

  it('turns the selection into a link and selects what is left to type', () => {
    expect(run('link', 'see [docs]')).toBe('see [docs]([https://])');
    expect(run('link', 'see []')).toBe('see [[text]](https://)');
  });

  it('cycles the heading level of the line: none, ##, ###, none', () => {
    expect(run('heading', 'Ti[]tle')).toBe('## [Title]');
    expect(run('heading', '## Ti[]tle')).toBe('### [Title]');
    expect(run('heading', '### Ti[]tle')).toBe('[Title]');
    expect(run('heading', '[]')).toBe('## [Heading]');
  });

  it('marks every selected line as a list item, and unmarks a marked list', () => {
    expect(run('bulletList', '[one\ntwo]')).toBe('[- one\n- two]');
    expect(run('bulletList', '[- one\n- two]')).toBe('[one\ntwo]');
    expect(run('numberedList', '[one\n- two]')).toBe('[1. one\n2. two]');
  });

  it('does not take the line after a selection that ends on a line break', () => {
    expect(run('bulletList', '[one\n]two')).toBe('- [one]\ntwo');
  });

  it('puts a table or a Mermaid diagram on lines of their own', () => {
    expect(run('table', 'intro[]')).toBe(
      'intro\n\n| [Column 1] | Column 2 |\n| --- | --- |\n| Cell | Cell |\n',
    );
    expect(run('mermaid', '[]\n\nafter')).toBe(
      '```mermaid\n[flowchart LR\n  A --> B]\n```\n\nafter',
    );
  });
});

describe('insertInline', () => {
  it('keeps a space against the words around the cursor', () => {
    expect(show('seeKAN', insertInline('seeKAN', 3, 3, 'KAN-12'))).toBe('see KAN-12[] KAN');
    expect(show('see ', insertInline('see ', 4, 4, 'KAN-12'))).toBe('see KAN-12[]');
  });

  it('writes on the next line when the cursor is on a code fence', () => {
    const source = '```js\ncode\n```';
    expect(show(source, insertInline(source, 3, 3, 'KAN-12'))).toBe('```js\nKAN-12[]\ncode\n```');
    expect(show(source, insertInline(source, 14, 14, 'KAN-12'))).toBe('```js\ncode\n```\nKAN-12[]');
  });
});

describe('insertBlock', () => {
  it('puts the text on lines of its own, between blank lines', () => {
    const image = '![d.drawio.svg](attachment:9)';
    expect(show('Intro.\nAfter.', insertBlock('Intro.\nAfter.', 7, 7, image))).toBe(
      `Intro.\n\n${image}[]\n\nAfter.`,
    );
    expect(show('Intro.', insertBlock('Intro.', 6, 6, image))).toBe(`Intro.\n\n${image}[]\n`);
    expect(show('', insertBlock('', 0, 0, image))).toBe(`${image}[]\n`);
    expect(show('A\n\nB', insertBlock('A\n\nB', 3, 3, image))).toBe(`A\n\n${image}[]\n\nB`);
  });
});
