// SPDX-License-Identifier: AGPL-3.0-only
import { linkParts } from './links';

describe('linkParts', () => {
  it('keeps text without links as one part', () => {
    expect(linkParts('no link here')).toEqual([{ text: 'no link here' }]);
    expect(linkParts('')).toEqual([]);
  });

  it('finds http and https links between text', () => {
    expect(linkParts('see https://example.com/a?b=1#c and http://x.org')).toEqual([
      { text: 'see ' },
      { text: 'https://example.com/a?b=1#c', url: 'https://example.com/a?b=1#c' },
      { text: ' and ' },
      { text: 'http://x.org', url: 'http://x.org' },
    ]);
  });

  it('leaves trailing punctuation and an unbalanced parenthesis out of the link', () => {
    expect(linkParts('(see https://example.com/a).')).toEqual([
      { text: '(see ' },
      { text: 'https://example.com/a', url: 'https://example.com/a' },
      { text: ').' },
    ]);
    expect(linkParts('https://en.wikipedia.org/wiki/A_(b), ok')[0]).toEqual({
      text: 'https://en.wikipedia.org/wiki/A_(b)',
      url: 'https://en.wikipedia.org/wiki/A_(b)',
    });
  });

  it('ignores other schemes and addresses without a host', () => {
    expect(linkParts('javascript:alert(1) ftp://x https://')).toEqual([
      { text: 'javascript:alert(1) ftp://x https://' },
    ]);
  });

  it('keeps line breaks around links', () => {
    const parts = linkParts('a\nhttps://x.org\nb');
    expect(parts.map((part) => part.text).join('')).toBe('a\nhttps://x.org\nb');
    expect(parts[1].url).toBe('https://x.org');
  });
});
