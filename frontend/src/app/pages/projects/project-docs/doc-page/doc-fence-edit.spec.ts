// SPDX-License-Identifier: AGPL-3.0-only
import { mermaidFences } from '../../../../shared/markdown-view/markdown-render';
import { fenceFor, fenceFragment } from './doc-fence-edit';

describe('fenceFragment', () => {
  it('replaces the content of the fence and keeps its fence lines', () => {
    const body = 'Intro.\n\n```mermaid\ngraph TD\nA-->B\n```\n\nAfter.';
    const [fence] = mermaidFences(body);
    expect(fenceFragment(body, fence, 'graph LR\nA-->C\n')).toEqual({
      original: '```mermaid\ngraph TD\nA-->B\n```',
      replacement: '```mermaid\ngraph LR\nA-->C\n```',
    });
  });

  it('keeps the indentation of a fence in a list', () => {
    const body = '- Step\n\n  ~~~mermaid\n  graph TD\n  ~~~\n';
    const [fence] = mermaidFences(body);
    expect(fenceFragment(body, fence, 'graph LR\n\nA-->B').replacement).toBe(
      '  ~~~mermaid\n  graph LR\n\n  A-->B\n  ~~~',
    );
  });

  it('keeps a fence in a quote inside the quote', () => {
    const body = 'Note:\n\n> ```mermaid\n> graph TD\n> ```\n\nAfter.';
    const [fence] = mermaidFences(body);
    expect(fenceFragment(body, fence, 'graph LR\n\nA-->B')).toEqual({
      original: '> ```mermaid\n> graph TD\n> ```',
      replacement: '> ```mermaid\n> graph LR\n>\n> A-->B\n> ```',
    });
    const quoted = fenceFragment(body, fence, 'graph LR').replacement;
    expect(mermaidFences(body.replace(fenceFragment(body, fence, '').original, quoted))).toEqual([
      { content: 'graph LR\n', start: 2, end: 5, index: 0 },
    ]);
  });

  it('makes the fence longer than a fence-like line of the source', () => {
    const body = '```mermaid\ngraph TD\n```';
    const [fence] = mermaidFences(body);
    expect(fenceFragment(body, fence, 'graph TD\n```\nA').replacement).toBe(
      '````mermaid\ngraph TD\n```\nA\n````',
    );
    expect(fenceFor('A\n  ````\nB')).toBe('`````');
    expect(fenceFor('plain')).toBe('```');
  });

  it('closes a fence left open at the end of the page', () => {
    const body = 'Intro.\n\n```mermaid\ngraph TD';
    const [fence] = mermaidFences(body);
    expect(fenceFragment(body, fence, 'graph LR')).toEqual({
      original: '```mermaid\ngraph TD',
      replacement: '```mermaid\ngraph LR\n```',
    });
  });

  it('takes the lines around a block written twice until it is unique', () => {
    const block = '```mermaid\ngraph TD\n```';
    const body = `${block}\n\nFirst.\n\n${block}\n\nSecond.`;
    const [, second] = mermaidFences(body);
    const fragment = fenceFragment(body, second, 'graph LR');
    expect(body.split(fragment.original).length - 1).toBe(1);
    expect(fragment.original).toBe(`${block}\n\nSecond.`);
    expect(fragment.replacement).toBe('```mermaid\ngraph LR\n```\n\nSecond.');
  });
});
