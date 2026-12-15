// SPDX-License-Identifier: AGPL-3.0-only
import { instanceKey } from './instance-key';

describe('instanceKey', () => {
  function documentWithBase(href: string | null): Document {
    const document = window.document.implementation.createHTMLDocument('');
    if (href !== null) {
      const base = document.createElement('base');
      base.setAttribute('href', href);
      document.head.append(base);
    }
    return document;
  }

  it('keeps the name at the root, so values stored before base paths existed stay', () => {
    expect(instanceKey('kn-theme', documentWithBase('/'))).toBe('kn-theme');
    expect(instanceKey('kn-theme', documentWithBase(null))).toBe('kn-theme');
  });

  it('tells the instances of one host apart by their base path', () => {
    expect(instanceKey('kanop-events', documentWithBase('/kanop/'))).toBe('kanop-events@/kanop');
    expect(instanceKey('kn-lang', documentWithBase('/tools/kanop/'))).toBe('kn-lang@/tools/kanop');
  });
});
