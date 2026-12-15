// SPDX-License-Identifier: AGPL-3.0-only
import { MermaidFence } from '../../../../shared/markdown-view/markdown-render';

/** The text a diagram's fragment request replaces in the body, and what it puts there. */
export interface FenceFragment {
  readonly original: string;
  readonly replacement: string;
}

const FENCE_MARKER = /(`{3,}|~{3,})/;

/**
 * A fence of `char` longer than any fence-like run that starts a line of `source`, so that no line
 * of the source closes it, and at least `min` long.
 */
export function fenceFor(source: string, char: '`' | '~' = '`', min = 3): string {
  const runs = source
    .split('\n')
    .map((line) => new RegExp(`^\\s*(\\${char}{3,})`).exec(line)?.[1].length ?? 0);
  return char.repeat(Math.max(min, ...runs.map((run) => run + 1)));
}

/**
 * The fence of `fence` in `body` with `source` as its new content. Each line keeps what came before
 * the opening marker (the `> ` of a quote, the indentation of a list item); the fence is closed if
 * it was not, and made longer when the source holds a line that would close it. When the same
 * block occurs more than once in the body, the lines after it (then before it) are added to both
 * sides until the original occurs once, as the fragment request requires.
 */
export function fenceFragment(body: string, fence: MermaidFence, source: string): FenceFragment {
  const lines = body.split('\n');
  const opening = lines[fence.start];
  const at = opening.search(FENCE_MARKER);
  const marker = FENCE_MARKER.exec(opening)![1];
  // A list marker before the fence stands for its width; a quote's `>` is repeated on each line.
  const prefix = opening.slice(0, at).replace(/[^\s>]/g, ' ');
  const last = lines[fence.end - 1];
  const closed =
    fence.end - 1 > fence.start &&
    new RegExp(`^[\\s>]*\\${marker[0]}{${marker.length},}\\s*$`).test(last);
  const content = source.replace(/\n+$/, '');
  const fenced = fenceFor(content, marker[0] as '`' | '~', marker.length);
  const block = [
    opening.slice(0, at) + fenced + opening.slice(at + marker.length),
    ...content.split('\n').map((line) => (line ? prefix + line : prefix.trimEnd())),
    fenced.length > marker.length || !closed ? prefix + fenced : last,
  ];

  let start = fence.start;
  let end = fence.end;
  const fragment = () => ({
    original: lines.slice(start, end).join('\n'),
    replacement: [
      ...lines.slice(start, fence.start),
      ...block,
      ...lines.slice(fence.end, end),
    ].join('\n'),
  });
  while (occurrences(body, fragment().original) > 1 && (end < lines.length || start > 0)) {
    if (end < lines.length) {
      end++;
    } else {
      start--;
    }
  }
  return fragment();
}

function occurrences(text: string, part: string): number {
  return text.split(part).length - 1;
}
