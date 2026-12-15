// SPDX-License-Identifier: AGPL-3.0-only
/** A run of plain text, or an http(s) address found in it. */
export interface TextPart {
  text: string;
  url?: string;
}

const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>"]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?'*]+$/;

// "(see https://host/a)" must not take the closing parenthesis, but "https://host/a_(b)" keeps its own.
function trimUrl(candidate: string): string {
  let url = candidate.replace(TRAILING_PUNCTUATION, '');
  while (/[)\]}]$/.test(url)) {
    const close = url.at(-1)!;
    const open = close === ')' ? '(' : close === ']' ? '[' : '{';
    if (url.split(open).length >= url.split(close).length) {
      break;
    }
    url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, '');
  }
  return url;
}

/** Splits plain text into text and http(s) links, in order; the parts joined give the text back. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let index = 0;
  for (const match of text.matchAll(URL_IN_TEXT)) {
    const url = trimUrl(match[0]);
    if (!/^https?:\/\/[^/?#]/i.test(url)) {
      continue;
    }
    if (match.index > index) {
      parts.push({ text: text.slice(index, match.index) });
    }
    parts.push({ text: url, url });
    index = match.index + url.length;
  }
  if (index < text.length) {
    parts.push({ text: text.slice(index) });
  }
  return parts;
}
